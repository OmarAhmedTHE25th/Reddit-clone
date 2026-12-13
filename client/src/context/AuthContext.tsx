import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from 'react';
import api, { AuthUser } from '../api/axios';

// Controls which screen `AuthModal` renders (`null` = modal closed)
export type AuthModalMode = 'login' | 'register' | 'forgot' | null;

export interface RegisterPayload {
  username: string;
  email: string;
  password: string;
  displayName?: string;
  turnstileToken?: string;
}

interface AuthResponse {
  token: string;
  user: AuthUser;
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;       // True until the initial `/auth/me` session check finishes
  isAuthenticated: boolean; // Convenience boolean derived from `Boolean(user)`
  authModal: AuthModalMode;
  openAuthModal: (mode: 'login' | 'register' | 'forgot') => void;
  closeAuthModal: () => void;
  login: (identifier: string, password: string) => Promise<AuthUser>;
  register: (payload: RegisterPayload) => Promise<AuthUser>;
  logout: () => void;
  updateUser: (updated: AuthUser) => void; // Called by `SettingsPage` after `PATCH /users/me`
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/*!
* @brief Top-level React provider managing the logged-in user, JWT persistence, and `AuthModal` state
*
* On mount, checks `localStorage.authToken` and verifies it against `GET /api/auth/me`
* so page refreshes preserve the session while automatically clearing expired/revoked tokens.
*/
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

  // Rehydrate session once on app boot
  useEffect(() => {
    let isMounted = true; // Guard against setting state if the provider unmounts mid-request

    async function restoreSession() {
      const token = localStorage.getItem('authToken');

      if (!token) {
        // Fast path: no token saved, skip the network round-trip
        if (isMounted) {
          setUser(null);
          setIsLoading(false);
        }
        return;
      }

      try {
        // Confirm the saved JWT is still valid and fetch fresh profile fields
        const res = await api.get<{ user: AuthUser }>('/auth/me');

        if (isMounted) {
          setUser(res.data.user);
        }
      } catch {
        // Token is expired, malformed, or belongs to a deleted account — drop it cleanly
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

  // Authenticate via email or username, persist JWT, and dismiss the modal on success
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

  // Create a new account, persist the returned JWT, and sign the user in immediately
  const register = useCallback(async (payload: RegisterPayload) => {
    const res = await api.post<AuthResponse>('/auth/register', payload);

    localStorage.setItem('authToken', res.data.token);
    setUser(res.data.user);
    setAuthModal(null);

    return res.data.user;
  }, []);

  // Client-side sign-out: removing the JWT stops the Axios interceptor from sending Bearer headers
  const logout = useCallback(() => {
    localStorage.removeItem('authToken');
    setUser(null);
  }, []);

  // Sync in-memory user object after profile edits so Navbar and Profile reflect changes immediately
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

/*!
* @brief Access auth state and actions from any component under `AuthProvider`
* @throws Error if called outside `<AuthProvider>` (catches wiring mistakes immediately)
*/
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);

  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }

  return ctx;
}
