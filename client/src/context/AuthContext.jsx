import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api, configureApiAuth } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [accessToken, setAccessToken] = useState(null);
  const [user, setUser] = useState(null);
  const [bootstrapping, setBootstrapping] = useState(true);

  const tokenRef = useRef(null);
  tokenRef.current = accessToken;

  const setSession = useCallback((token, nextUser) => {
    tokenRef.current = token;
    setAccessToken(token);
    if (nextUser !== undefined) {
      setUser(nextUser);
    }
  }, []);

  const clearSession = useCallback(() => {
    tokenRef.current = null;
    setAccessToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    configureApiAuth({
      getAccessToken: () => tokenRef.current,
      onTokenRefreshed: (token, nextUser) => setSession(token, nextUser),
      onAuthFailure: () => clearSession(),
    });
  }, [setSession, clearSession]);

  // Restore session on mount from HttpOnly refresh cookie (never localStorage)
  useEffect(() => {
    let active = true;
    async function restore() {
      try {
        const res = await api.post('/auth/refresh');
        if (active) {
          setSession(res.data.accessToken, res.data.user);
        }
      } catch {
        if (active) {
          clearSession();
        }
      } finally {
        if (active) {
          setBootstrapping(false);
        }
      }
    }
    restore();
    return () => {
      active = false;
    };
  }, [setSession, clearSession]);

  const login = useCallback(
    async ({ email, password }) => {
      const res = await api.post('/auth/login', { email, password });
      setSession(res.data.accessToken, res.data.user);
      return res.data.user;
    },
    [setSession]
  );

  const register = useCallback(
    async ({ name, email, password }) => {
      const res = await api.post('/auth/register', { name, email, password });
      setSession(res.data.accessToken, res.data.user);
      return res.data.user;
    },
    [setSession]
  );

  const refreshProfile = useCallback(async () => {
    const res = await api.get('/users/me');
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const logoutAll = useCallback(async () => {
    try {
      await api.post('/auth/logout-all');
    } finally {
      clearSession();
    }
  }, [clearSession]);

  return (
    <AuthContext.Provider
      value={{
        user,
        accessToken,
        bootstrapping,
        isAuthenticated: Boolean(accessToken && user),
        login,
        register,
        logout,
        logoutAll,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
