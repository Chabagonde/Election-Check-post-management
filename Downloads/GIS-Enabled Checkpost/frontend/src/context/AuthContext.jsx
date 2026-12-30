import { createContext, useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  clearStoredAuth,
  getStoredToken,
  getStoredUser,
  setStoredAuth,
} from '../services/api';
import { authService } from '../services/authService';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getStoredUser());
  const [token, setToken] = useState(() => getStoredToken());
  const [loading, setLoading] = useState(Boolean(getStoredToken()));

  const refreshProfile = useCallback(async () => {
    const activeToken = getStoredToken();
    if (!activeToken) {
      setUser(null);
      setToken(null);
      setLoading(false);
      return null;
    }
    try {
      const freshUser = await authService.getMe();
      setUser(freshUser);
      setStoredAuth(activeToken, freshUser);
      return freshUser;
    } catch {
      clearStoredAuth();
      setUser(null);
      setToken(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (getStoredToken()) {
      refreshProfile();
    } else {
      setLoading(false);
    }
  }, [refreshProfile]);

  useEffect(() => {
    const handleExpired = () => {
      setUser(null);
      setToken(null);
      toast.error('Session expired. Please sign in again.');
    };
    window.addEventListener('ecp:auth-expired', handleExpired);
    return () => window.removeEventListener('ecp:auth-expired', handleExpired);
  }, []);

  const login = useCallback(async (username, password) => {
    const result = await authService.login(username, password);
    setStoredAuth(result.accessToken, result.user);
    setToken(result.accessToken);
    setUser(result.user);
    return result.user;
  }, []);

  const register = useCallback(async (payload) => {
    const result = await authService.register(payload);
    setStoredAuth(result.accessToken, result.user);
    setToken(result.accessToken);
    setUser(result.user);
    return result.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      if (getStoredToken()) {
        await authService.logout();
      }
    } catch {
      // Clear local auth even if server token already expired
    } finally {
      clearStoredAuth();
      setUser(null);
      setToken(null);
    }
  }, []);

  const hasRole = useCallback(
    (...roles) => Boolean(user && roles.includes(user.role)),
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(token && user),
        login,
        register,
        logout,
        refreshProfile,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
