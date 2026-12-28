import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { ClientUser } from '../portal/types';
import { useRouter } from '../router/RouterContext';
import { clearSessionDashboardCache } from '../lib/sessionDashboardCache';

interface LoginResult {
  success: boolean;
  error?: string;
  role?: 'client' | 'admin' | 'pending' | 'affiliate' | 'none';
  availableRoles?: Array<'admin' | 'client' | 'affiliate'>;
  multiRole?: boolean;
}

interface ResetResult {
  success: boolean;
  error?: string;
}

type PortalRole = 'client' | 'admin' | 'affiliate';
const SELECTED_PORTAL_ROLE_KEY = 'avio_portal_selected_role';

function getStoredPortalRole(): PortalRole | undefined {
  try {
    const role = localStorage.getItem(SELECTED_PORTAL_ROLE_KEY);
    return role === 'client' || role === 'admin' || role === 'affiliate' ? role : undefined;
  } catch {
    return undefined;
  }
}

function storePortalRole(role: PortalRole | undefined) {
  try {
    if (role) localStorage.setItem(SELECTED_PORTAL_ROLE_KEY, role);
    else localStorage.removeItem(SELECTED_PORTAL_ROLE_KEY);
  } catch {
    // The selected portal is a convenience preference, not an authorization control.
  }
}

interface PortalAuthContextType {
  user: ClientUser | null;
  token: string | null;
  isLoading: boolean;
  isRecoveryMode: boolean;
  login: (email: string, pass: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
  switchRole: (role: 'client' | 'admin' | 'affiliate') => void;
  requestPasswordReset: (email: string) => Promise<ResetResult>;
  updatePassword: (newPassword: string) => Promise<ResetResult>;
  updateUser: (updatedUser: ClientUser) => void;
  refreshUser: (preferredRole?: PortalRole) => Promise<void>;
}

const PortalAuthContext = createContext<PortalAuthContextType | null>(null);

const TOKEN_KEY = 'avio_portal_token';

type SupabaseModule = typeof import('../lib/supabase');
let supabaseModulePromise: Promise<SupabaseModule> | null = null;

function loadSupabaseModule(): Promise<SupabaseModule> {
  if (!supabaseModulePromise) {
    supabaseModulePromise = import('../lib/supabase');
  }
  return supabaseModulePromise;
}

function hasStoredSupabaseSession(): boolean {
  try {
    return Object.keys(localStorage).some((key) => key.startsWith('sb-') && key.endsWith('-auth-token'));
  } catch {
    return false;
  }
}

function isAuthBootstrapRoute(path: string): boolean {
  return path.startsWith('/portal') ||
    path.startsWith('/admin') ||
    path.startsWith('/affiliate') ||
    path === '/login' ||
    path === '/reset-password' ||
    path === '/affiliate-activate' ||
    path === '/pending-activation';
}

export function PortalAuthProvider({ children }: { children: ReactNode }) {
  const { path } = useRouter();
  const [user, setUser] = useState<ClientUser | null>(null);
  const [token, setToken] = useState<string | null>(() => {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRecoveryMode, setIsRecoveryMode] = useState<boolean>(false);

  // Helper: fetch server-verified user profile using access token
  const fetchUserProfile = useCallback(async (authToken: string, preferredRole?: PortalRole): Promise<ClientUser | null> => {
    try {
      const res = await fetch('/api/portal/auth/me', {
        headers: {
          Authorization: `Bearer ${authToken}`,
          ...(preferredRole ? { 'X-Portal-Role': preferredRole } : {}),
        },
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success && data.user) {
          return data.user as ClientUser;
        }
      }
      return null;
    } catch (err) {
      console.warn('Failed to fetch verified user profile:', err);
      return null;
    }
  }, []);

  // Check URL hash for recovery mode token on initial load
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash || '';
      const search = window.location.search || '';
      if (hash.includes('type=recovery') || search.includes('type=recovery')) {
        setIsRecoveryMode(true);
      }
    }
  }, []);

  // Load the Supabase browser SDK only when authentication can be used.
  // Public visitors without an existing session do not need this large dependency.
  const shouldBootstrapAuth = Boolean(token) || hasStoredSupabaseSession() || isAuthBootstrapRoute(path);

  useEffect(() => {
    let isMounted = true;
    let authListener: { unsubscribe: () => void } | null = null;

    async function initializeSession() {
      if (!shouldBootstrapAuth) {
        if (isMounted) setIsLoading(false);
        return;
      }

      if (isMounted) setIsLoading(true);

      const storedToken = (() => {
        try {
          return localStorage.getItem(TOKEN_KEY);
        } catch {
          return null;
        }
      })();
      const storedRole = getStoredPortalRole();

      try {
        const { supabase, isClientSupabaseConfigured } = await loadSupabaseModule();
        if (!isMounted) return;

        if (isClientSupabaseConfigured && supabase) {
          const { data: { session }, error: sessionError } = await supabase.auth.getSession();
          if (sessionError) {
            console.warn('Supabase getSession error:', sessionError.message);
          }

          if (session?.access_token) {
            const profile = await fetchUserProfile(session.access_token, storedRole);
            if (isMounted && profile) {
              setUser(profile);
              setToken(session.access_token);
              try {
                localStorage.setItem(TOKEN_KEY, session.access_token);
              } catch {
                // ignore
              }
            } else if (isMounted) {
              try {
                localStorage.removeItem(TOKEN_KEY);
              } catch {
                // ignore
              }
              setUser(null);
              setToken(null);
            }
          } else if (storedToken) {
            const profile = await fetchUserProfile(storedToken, storedRole);
            if (isMounted && profile) {
              setUser(profile);
              setToken(storedToken);
            } else if (isMounted) {
              try {
                localStorage.removeItem(TOKEN_KEY);
              } catch {
                // ignore
              }
              setUser(null);
              setToken(null);
            }
          }
        } else {
          if (storedToken) {
            try {
              localStorage.removeItem(TOKEN_KEY);
            } catch {
              // ignore
            }
          }
          if (isMounted) {
            setUser(null);
            setToken(null);
          }
        }

        if (isMounted && isClientSupabaseConfigured && supabase) {
          const { data } = supabase.auth.onAuthStateChange(async (event, session) => {
            if (!isMounted) return;

            if (event === 'PASSWORD_RECOVERY') {
              setIsRecoveryMode(true);
            }

            if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
              if (session?.access_token) {
                setToken(session.access_token);
                try {
                  localStorage.setItem(TOKEN_KEY, session.access_token);
                } catch {
                  // ignore
                }
                const profile = await fetchUserProfile(session.access_token, getStoredPortalRole());
                if (isMounted && profile) {
                  setUser(profile);
                }
              }
            } else if (event === 'SIGNED_OUT') {
              setUser(null);
              setToken(null);
              try {
                localStorage.removeItem(TOKEN_KEY);
                localStorage.removeItem(SELECTED_PORTAL_ROLE_KEY);
              } catch {
                // ignore
              }
            }
          });
          authListener = data.subscription;
        }
      } catch (err) {
        console.warn('Session restoration failed:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    initializeSession();

    return () => {
      isMounted = false;
      if (authListener) authListener.unsubscribe();
    };
  }, [fetchUserProfile, shouldBootstrapAuth]);

  const login = async (
    email: string,
    pass: string
  ): Promise<LoginResult> => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !pass) {
      return { success: false, error: 'Please enter both your email address and password.' };
    }

    try {
      setIsLoading(true);
      const { supabase, isClientSupabaseConfigured } = await loadSupabaseModule();
      if (!isClientSupabaseConfigured || !supabase) {
        return {
          success: false,
          error: 'Live Supabase project is not connected. Please configure SUPABASE_URL and SUPABASE_ANON_KEY in your environment variables.',
        };
      }

      // Route credentials through AVIO's protected endpoint so the application
      // limiter and Cloudflare edge rule are applied.
      const response = await fetch('/api/portal/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password: pass }),
      });
      const result = await response.json().catch(() => null);

      if (!response.ok || !result?.success || !result?.session?.access_token || !result?.session?.refresh_token) {
        return {
          success: false,
          error: typeof result?.error === 'string'
            ? result.error
            : 'Invalid email address or password. Please try again.',
        };
      }

      // Hydrate the existing browser Supabase client to preserve persistent
      // storage and automatic refresh across reloads.
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: result.session.access_token,
        refresh_token: result.session.refresh_token,
      });
      if (sessionError) {
        await supabase.auth.signOut().catch(() => undefined);
        return {
          success: false,
          error: 'Authentication succeeded, but the secure session could not be established. Please try again.',
        };
      }

      const accessToken = result.session.access_token;
      if (result.user?.role === 'admin' || result.user?.role === 'client' || result.user?.role === 'affiliate') {
        storePortalRole(result.user.role);
      }
      setToken(accessToken);
      try {
        localStorage.setItem(TOKEN_KEY, accessToken);
      } catch {
        // ignore
      }

      const profile = await fetchUserProfile(accessToken, getStoredPortalRole());
      if (!profile) {
        await supabase.auth.signOut().catch(() => undefined);
        try {
          localStorage.removeItem(TOKEN_KEY);
        } catch {
          // ignore
        }
        setToken(null);
        setUser(null);
        return {
          success: false,
          error: 'Failed to verify account authorization. Please contact operations.',
        };
      }

      setUser(profile);
      const hasMultipleRoles = Boolean(profile.availableRoles && profile.availableRoles.length > 1);
      return {
        success: true,
        role: profile.role,
        availableRoles: profile.availableRoles,
        multiRole: hasMultipleRoles,
      };
    } catch {
      return { success: false, error: 'Unable to connect to authentication server. Please check your connection and try again.' };
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    if (token) clearSessionDashboardCache(token);
    setIsLoading(true);
    try {
      const { supabase, isClientSupabaseConfigured } = await loadSupabaseModule();
      if (isClientSupabaseConfigured && supabase) {
        await supabase.auth.signOut();
      }
      if (token) {
        await fetch('/api/portal/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    } catch (err) {
      console.warn('Logout notice:', err);
    } finally {
      setUser(null);
      setToken(null);
      setIsRecoveryMode(false);
      try {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(SELECTED_PORTAL_ROLE_KEY);
      } catch {
        // ignore
      }
      setIsLoading(false);
    }
  };

  const requestPasswordReset = async (email: string): Promise<ResetResult> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      return { success: false, error: 'Please enter your email address.' };
    }

    try {
      // Always use the server recovery route. It creates a single-use token and
      // sends the branded AVIO CLOUD email through the transactional outbox.
      // Never derive an auth redirect from the current browser origin: local
      // previews can otherwise generate localhost:3000 recovery links.
      const res = await fetch('/api/portal/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail }),
      });

      const resData = await res.json();
      if (!res.ok || !resData.success) {
        return { success: false, error: resData.error || 'Failed to dispatch password recovery request.' };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to send password reset request.' };
    }
  };

  const updatePassword = async (newPassword: string): Promise<ResetResult> => {
    if (!newPassword || newPassword.length < 8) {
      return { success: false, error: 'Password must be at least 8 characters long.' };
    }

    try {
      const { supabase, isClientSupabaseConfigured } = await loadSupabaseModule();
      if (isClientSupabaseConfigured && supabase) {
        const { error } = await supabase.auth.updateUser({
          password: newPassword,
        });

        if (error) {
          const rawMsg = error.message || '';
          let userMsg = rawMsg;
          if (rawMsg.includes('Auth session missing') || rawMsg.includes('invalid') || rawMsg.includes('expired')) {
            userMsg = 'Your password recovery link is invalid or has expired. Please request a new link.';
          }
          return { success: false, error: userMsg };
        }
        return { success: true };
      }

      return { success: false, error: 'Supabase client is not configured for password updates.' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to update password.' };
    }
  };

  const switchRole = useCallback((newRole: 'client' | 'admin' | 'affiliate') => {
    setUser((prev) => {
      if (!prev) return null;
      if (prev.availableRoles && !prev.availableRoles.includes(newRole)) {
        return prev;
      }
      storePortalRole(newRole);
      return {
        ...prev,
        role: newRole,
      };
    });
  }, []);

  const updateUser = (updatedUser: ClientUser) => {
    setUser(updatedUser);
  };

  const refreshUser = useCallback(async (preferredRole?: PortalRole) => {
    if (!token) return;
    const currentRole = user?.role === 'admin' || user?.role === 'client' || user?.role === 'affiliate'
      ? user.role
      : undefined;
    const profile = await fetchUserProfile(token, preferredRole || currentRole || getStoredPortalRole());
    if (profile) {
      setUser(profile);
      if (profile.role === 'admin' || profile.role === 'client' || profile.role === 'affiliate') {
        storePortalRole(profile.role);
      }
    }
  }, [token, user?.role, fetchUserProfile]);

  return (
    <PortalAuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isRecoveryMode,
        login,
        logout,
        switchRole,
        requestPasswordReset,
        updatePassword,
        updateUser,
        refreshUser,
      }}
    >
      {children}
    </PortalAuthContext.Provider>
  );
}

export function usePortalAuth() {
  const ctx = useContext(PortalAuthContext);
  if (!ctx) {
    throw new Error('usePortalAuth must be used within a PortalAuthProvider');
  }
  return ctx;
}
