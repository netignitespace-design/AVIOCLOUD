import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { ClientUser } from '../portal/types';
import { supabase, isClientSupabaseConfigured } from '../lib/supabase';

interface LoginResult {
  success: boolean;
  error?: string;
  role?: 'client' | 'admin' | 'pending';
}

interface ResetResult {
  success: boolean;
  error?: string;
}

interface PortalAuthContextType {
  user: ClientUser | null;
  token: string | null;
  isLoading: boolean;
  isRecoveryMode: boolean;
  login: (email: string, pass: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<ResetResult>;
  updatePassword: (newPassword: string) => Promise<ResetResult>;
  updateUser: (updatedUser: ClientUser) => void;
  refreshUser: () => Promise<void>;
}

const PortalAuthContext = createContext<PortalAuthContextType | null>(null);

const TOKEN_KEY = 'avio_portal_token';

export function PortalAuthProvider({ children }: { children: ReactNode }) {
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
  const fetchUserProfile = useCallback(async (authToken: string): Promise<ClientUser | null> => {
    try {
      const res = await fetch('/api/portal/auth/me', {
        headers: {
          Authorization: `Bearer ${authToken}`,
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

  // Listen to Supabase Auth State and restore session on mount
  useEffect(() => {
    let isMounted = true;

    async function initializeSession() {
      if (isClientSupabaseConfigured && supabase) {
        try {
          const { data: { session }, error: sessionError } = await supabase.auth.getSession();
          if (sessionError) {
            console.warn('Supabase getSession error:', sessionError.message);
          }

          if (session?.access_token) {
            const profile = await fetchUserProfile(session.access_token);
            if (isMounted) {
              if (profile) {
                setUser(profile);
                setToken(session.access_token);
                try {
                  localStorage.setItem(TOKEN_KEY, session.access_token);
                } catch {
                  // ignore storage error
                }
              } else {
                setUser(null);
                setToken(null);
                try {
                  localStorage.removeItem(TOKEN_KEY);
                } catch {
                  // ignore
                }
              }
            }
          } else if (token) {
            // Check legacy token if no active Supabase session
            const profile = await fetchUserProfile(token);
            if (isMounted) {
              if (profile) {
                setUser(profile);
              } else {
                setUser(null);
                setToken(null);
                try {
                  localStorage.removeItem(TOKEN_KEY);
                } catch {
                  // ignore
                }
              }
            }
          } else {
            if (isMounted) {
              setUser(null);
            }
          }
        } catch (err) {
          console.warn('Session restoration failed:', err);
          if (isMounted) {
            setUser(null);
          }
        } finally {
          if (isMounted) {
            setIsLoading(false);
          }
        }
      } else {
        // Fallback when Supabase is not configured on client
        if (token) {
          const profile = await fetchUserProfile(token);
          if (isMounted) {
            if (profile) {
              setUser(profile);
            } else {
              setUser(null);
              setToken(null);
              try {
                localStorage.removeItem(TOKEN_KEY);
              } catch {
                // ignore
              }
            }
          }
        }
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    initializeSession();

    // Supabase Auth Event Subscription
    let authListener: { unsubscribe: () => void } | null = null;
    if (isClientSupabaseConfigured && supabase) {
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
            const profile = await fetchUserProfile(session.access_token);
            if (isMounted && profile) {
              setUser(profile);
            }
          }
        } else if (event === 'SIGNED_OUT') {
          setUser(null);
          setToken(null);
          setIsRecoveryMode(false);
          try {
            localStorage.removeItem(TOKEN_KEY);
          } catch {
            // ignore
          }
        }
      });
      authListener = data.subscription;
    }

    return () => {
      isMounted = false;
      if (authListener) {
        authListener.unsubscribe();
      }
    };
  }, [fetchUserProfile, token]);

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

      // 1. Real Supabase Authentication
      if (isClientSupabaseConfigured && supabase) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password: pass,
        });

        if (error) {
          const rawMsg = error.message || '';
          let userMsg = 'Invalid email address or password.';
          if (rawMsg.includes('Invalid login credentials')) {
            userMsg = 'Invalid email address or password. Please verify your credentials and try again.';
          } else if (rawMsg.includes('Email not confirmed')) {
            userMsg = 'Your email address has not been confirmed yet. Please verify your email or contact support.';
          } else if (rawMsg.includes('Too many requests') || rawMsg.includes('rate limit')) {
            userMsg = 'Too many failed login attempts. Please wait a few moments before trying again.';
          } else if (rawMsg.includes('Network') || rawMsg.includes('Failed to fetch')) {
            userMsg = 'Network error connecting to authentication server. Please check your connection.';
          } else {
            userMsg = rawMsg;
          }
          return { success: false, error: userMsg };
        }

        if (data?.session?.access_token) {
          const accessToken = data.session.access_token;
          setToken(accessToken);
          try {
            localStorage.setItem(TOKEN_KEY, accessToken);
          } catch {
            // ignore
          }

          // Fetch trusted role & profile from server
          const profile = await fetchUserProfile(accessToken);
          if (profile) {
            setUser(profile);
            return { success: true, role: profile.role };
          } else {
            // Fallback unassigned user
            const fallbackUser: ClientUser = {
              id: data.user.id,
              email: data.user.email || cleanEmail,
              fullName: (data.user.user_metadata?.full_name as string) || cleanEmail.split('@')[0],
              businessName: 'Management Account',
              phone: '',
              role: 'pending',
              avatarInitials: cleanEmail.slice(0, 2).toUpperCase(),
              notificationsEnabled: {
                projectMilestones: true,
                supportReplies: true,
                invoices: true,
                maintenanceNotices: true,
              },
              createdAt: data.user.created_at,
            };
            setUser(fallbackUser);
            return { success: true, role: 'pending' };
          }
        }
      }

      // 2. Server-side login endpoint fallback
      const res = await fetch('/api/portal/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password: pass }),
      });

      const resData = await res.json();
      if (!res.ok || !resData.success) {
        return { success: false, error: resData.error || 'Authentication failed. Please verify your credentials.' };
      }

      setUser(resData.user);
      setToken(resData.token);
      try {
        localStorage.setItem(TOKEN_KEY, resData.token);
      } catch {
        // ignore
      }
      return { success: true, role: resData.user?.role };
    } catch (err: any) {
      return { success: false, error: err.message || 'Unable to connect to authentication server.' };
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    setIsLoading(true);
    try {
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
      if (isClientSupabaseConfigured && supabase) {
        const redirectUrl = `${window.location.origin}/reset-password`;
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: redirectUrl,
        });

        if (error) {
          if (error.message.includes('rate limit') || error.message.includes('Too many requests')) {
            return {
              success: false,
              error: 'Too many password recovery requests. Please wait a few moments before trying again.',
            };
          }
          return { success: false, error: error.message };
        }
        return { success: true };
      }

      // If client Supabase SDK not initialized, call server endpoint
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

  const updateUser = (updatedUser: ClientUser) => {
    setUser(updatedUser);
  };

  const refreshUser = async () => {
    if (!token) return;
    const profile = await fetchUserProfile(token);
    if (profile) {
      setUser(profile);
    }
  };

  return (
    <PortalAuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isRecoveryMode,
        login,
        logout,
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
