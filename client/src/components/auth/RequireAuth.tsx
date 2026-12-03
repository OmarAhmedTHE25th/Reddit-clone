import { type ReactNode } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';

interface RequireAuthProps {
  children: ReactNode;
  title?: string;   // Custom heading shown to logged-out visitors
  message?: string; // Custom explanation shown under the heading
}

/*!
* @brief Route-level guard component for pages that require a signed-in user (`/settings`, `/submit`, etc.)
*
* Instead of hard-redirecting to `/` and losing the user's URL, renders a clean inline prompt
* that opens `AuthModal` in place — once they log in, `children` renders automatically at the same route.
*/
export default function RequireAuth({
  children,
  title = 'Log in to continue',
  message = 'You need to be logged in to access this page.',
}: RequireAuthProps) {
  const { isAuthenticated, isLoading, openAuthModal } = useAuth();

  // Hold off rendering the login prompt until `AuthContext`'s initial `/auth/me` check finishes
  // so logged-in users don't see a flash of the "Log in to continue" card on page refresh.
  if (isLoading) {
    return (
      <div className="page-container">
        <div className="card card-body">Loading...</div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="page-container">
        <div
          className="card card-body"
          style={{ textAlign: 'center', padding: '48px 20px' }}
        >
          <h2 style={{ margin: '0 0 8px' }}>{title}</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '20px' }}>
            {message}
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => openAuthModal('login')}
          >
            Log In
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
