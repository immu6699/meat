import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, clearTokens, getAccessToken, setTokens } from '../lib/api';
import type { PublicSettings, TokenResponse, UserSummary } from '../types/api';

interface AuthContextValue {
  user: UserSummary | null;
  settings: PublicSettings | null;
  loading: boolean;
  authModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  loginWithTokens: (res: TokenResponse) => void;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const refreshUser = useCallback(async () => {
    const token = getAccessToken();
    if (!token) {
      setUser(null);
      return;
    }
    try {
      const me = await apiRequest<UserSummary>('/auth/me');
      setUser(me);
    } catch {
      clearTokens();
      setUser(null);
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const pub = await apiRequest<PublicSettings>('/catalog/settings/public');
        setSettings(pub);
      } catch {
        // leave null
      }
      await refreshUser();
      setLoading(false);
    })();
  }, [refreshUser]);

  const loginWithTokens = useCallback((res: TokenResponse) => {
    setTokens(res.access_token, res.refresh_token);
    setUser(res.user);
    setAuthModalOpen(false);
  }, []);

  const logout = useCallback(async () => {
    const refresh = localStorage.getItem('primecut_refresh_token');
    if (refresh) {
      try {
        await apiRequest('/auth/logout', {
          method: 'POST',
          body: JSON.stringify({ refresh_token: refresh }),
        });
      } catch {
        // ignore network error on logout
      }
    }
    clearTokens();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        loading,
        authModalOpen,
        openAuthModal: () => setAuthModalOpen(true),
        closeAuthModal: () => setAuthModalOpen(false),
        loginWithTokens,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
