import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, setAuthToken } from '../services/api';
import type { User, UserRole } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  selectedCity: string;
  setSelectedCity: (city: string) => void;
  cities: string[];
  refreshUser: () => Promise<void>;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    role: 'customer' | 'owner';
  }) => Promise<User>;
  logout: () => Promise<void>;
  hasRole: (...roles: UserRole[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedCity, setSelectedCity] = useState<string>('All');
  const [cities, setCities] = useState<string[]>(['Nagpur', 'Bengaluru', 'Mumbai', 'New Delhi', 'Hyderabad']);

  const refreshUser = useCallback(async () => {
    try {
      const resp = await api.get('/auth/session');
      const currentUser = resp.data?.data?.user || null;
      setUser(currentUser);
      if (!currentUser) {
        setAuthToken(null);
      }
    } catch {
      setUser(null);
      setAuthToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
    api
      .get('/restaurants', { params: { limit: 1 } })
      .then((resp) => {
        const list = resp.data?.data?.cities;
        if (Array.isArray(list) && list.length > 0) {
          setCities(list);
        }
      })
      .catch(() => null);
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string): Promise<User> => {
    const resp = await api.post('/auth/login', { email, password });
    const { token, user: loggedInUser } = resp.data.data;
    setAuthToken(token);
    setUser(loggedInUser);
    return loggedInUser;
  }, []);

  const register = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      phone?: string;
      role: 'customer' | 'owner';
    }): Promise<User> => {
      const resp = await api.post('/auth/register', payload);
      const { token, user: createdUser } = resp.data.data;
      setAuthToken(token);
      setUser(createdUser);
      return createdUser;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      setAuthToken(null);
      setUser(null);
      return;
    }
    setAuthToken(null);
    setUser(null);
  }, []);

  const hasRole = useCallback(
    (...roles: UserRole[]) => Boolean(user && roles.includes(user.role)),
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        selectedCity,
        setSelectedCity,
        cities,
        refreshUser,
        login,
        register,
        logout,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
