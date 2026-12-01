import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from 'react';
import api, { AuthUser } from '../api/axios';

export type AuthModalMode = 'login' | 'register' | null;

export interface RegisterPayload {
  username: string;
  email: string;
  password: string;
  displayName?: string;
}

interface AuthResponse {
  token: string;
  user: AuthUser;
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  authModal: AuthModalMode;
  openAuthModal: (mode: 'login' | 'register') => void;
  closeAuthModal: () => void;
  login: (identifier: string, password: string) => Promise<AuthUser>;
  register: (payload: RegisterPayload) => Promise<AuthUser>;
  logout: () => void;
  updateUser: (updated: AuthUser) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [authModal, setAuthModal] = useState<AuthModalMode>(null);

  const openAuthModal = useCallback((mode: 'login' | 'register') => {
    setAuthModal(mode);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModal(null);
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function restoreSession() {
      const token = localStorage.getItem('authToken');

      if (!token) {
        if (isMounted) {
          setUser(null);
          setIsLoading(false);
        }
        return;
      }

      try {
        const res = await api.get<{ user: AuthUser }>('/auth/me');

        if (isMounted) {
          setUser(res.data.user);
        }
      } catch {
        localStorage.removeItem('authToken');

        if (isMounted) {
          setUser(null);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    void restoreSession();

    return () => {
      isMounted = false;
    };
  }, []);

  const login = useCallback(async (identifier: string, password: string) => {
    const res = await api.post<AuthResponse>('/auth/login', {
      identifier,
      password,
    });

    localStorage.setItem('authToken', res.data.token);
    setUser(res.data.user);
    setAuthModal(null);

    return res.data.user;
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const res = await api.post<AuthResponse>('/auth/register', payload);

    localStorage.setItem('authToken', res.data.token);
    setUser(res.data.user);
    setAuthModal(null);

    return res.data.user;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('authToken');
    setUser(null);
  }, []);

  const updateUser = useCallback((updated: AuthUser) => {
    setUser(updated);
  }, []);

  return (
      <AuthContext.Provider
          value={{
            user,
            isLoading,
            isAuthenticated: Boolean(user),
            authModal,
            openAuthModal,
            closeAuthModal,
            login,
            register,
            logout,
            updateUser,
          }}
      >
        {children}
      </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);

  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }

  return ctx;
}