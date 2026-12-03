import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from 'react';
import api, { AuthUser } from '../api/axios';

export type AuthModalMode = 'login' | 'register' | 'forgot' | null;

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
  openAuthModal: (mode: 'login' | 'register' | 'forgot') => void;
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

  const openAuthModal = useCallback((mode: 'login' | 'register' | 'forgot') => {
    setAuthModal(mode);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModal(null);
  }, []);

  // Rehydrate session on initial mount
  useEffect(() => {
    let isMounted = true;

    async function restoreSession() {
      // Check for an existing token in local storage
      const token = localStorage.getItem('authToken');

      if (!token) {
        // No token found, user is not logged in
        if (isMounted) {
          setUser(null);
          setIsLoading(false);
        }
        return;
      }

      try {
        // Token exists, verify it with the server and get user details
        const res = await api.get<{ user: AuthUser }>('/auth/me');

        if (isMounted) {
          setUser(res.data.user);
        }
      } catch {
        // Token is invalid or expired, clear it
        localStorage.removeItem('authToken');

        if (isMounted) {
          setUser(null);
        }
      } finally {
        // Mark loading as complete after session check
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
    // Send login request to the server
    const res = await api.post<AuthResponse>('/auth/login', {
      identifier,
      password,
    });

    // Store the returned token for subsequent requests
    localStorage.setItem('authToken', res.data.token);
    // Update state with user info and close modal
    setUser(res.data.user);
    setAuthModal(null);

    return res.data.user;
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    // Send registration request to the server
    const res = await api.post<AuthResponse>('/auth/register', payload);

    // Store the returned token and update user state
    localStorage.setItem('authToken', res.data.token);
    setUser(res.data.user);
    setAuthModal(null);

    return res.data.user;
  }, []);

  const logout = useCallback(() => {
    // Clear token and user state to sign out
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