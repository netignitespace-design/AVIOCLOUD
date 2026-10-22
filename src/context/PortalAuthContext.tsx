import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { ClientUser } from '../portal/types';

interface PortalAuthContextType {
  user: ClientUser | null;
  token: string | null;
  isLoading: boolean;
  login: (
    email: string,
    pass: string,
    options?: { isDevPreview?: boolean; targetRole?: 'client' | 'admin' }
  ) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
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

  // Validate session on mount or token change
  useEffect(() => {
    let isMounted = true;

    async function checkAuth() {
      if (!token) {
        if (isMounted) {
          setUser(null);
          setIsLoading(false);
        }
        return;
      }

      try {
        const res = await fetch('/api/portal/auth/me', {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (res.ok) {
          const data = await res.json();
          if (isMounted && data.success && data.user) {
            setUser(data.user);
          } else {
            throw new Error('Invalid user payload');
          }
        } else {
          // Token invalid or expired
          if (isMounted) {
            setUser(null);
            setToken(null);
            try {
              localStorage.removeItem(TOKEN_KEY);
            } catch {
              // ignore
            }
          }
        }
      } catch (err) {
        console.warn('Auth verification check failed:', err);
        if (isMounted) {
          setUser(null);
          setToken(null);
          try {
            localStorage.removeItem(TOKEN_KEY);
          } catch {
            // ignore
          }
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    checkAuth();

    return () => {
      isMounted = false;
    };
  }, [token]);

  const login = async (
    email: string,
    pass: string,
    options?: { isDevPreview?: boolean; targetRole?: 'client' | 'admin' }
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      setIsLoading(true);
      const res = await fetch('/api/portal/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password: pass,
          isDevPreview: options?.isDevPreview,
          targetRole: options?.targetRole,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || 'Authentication failed.' };
      }

      setUser(data.user);
      setToken(data.token);
      try {
        localStorage.setItem(TOKEN_KEY, data.token);
      } catch {
        // ignore
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Unable to connect to login server.' };
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    if (token) {
      try {
        await fetch('/api/portal/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // ignore network error on logout
      }
    }
    setUser(null);
    setToken(null);
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      // ignore
    }
  };

  const updateUser = (updatedUser: ClientUser) => {
    setUser(updatedUser);
  };

  const refreshUser = async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/portal/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.user) {
          setUser(data.user);
        }
      }
    } catch (err) {
      console.warn('Error refreshing user:', err);
    }
  };

  return (
    <PortalAuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        login,
        logout,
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
