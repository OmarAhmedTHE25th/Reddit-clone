import { type ReactNode } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';

interface RequireAuthProps {
  children: ReactNode;
  title?: string;
  message?: string;
}

export default function RequireAuth({
  children,
  title = 'Log in to continue',
  message = 'You need to be logged in to access this page.',
}: RequireAuthProps) {
  const { isAuthenticated, isLoading, openAuthModal } = useAuth();

  // Wait for session rehydration to complete
  if (isLoading) {
    return (
      <div className="page-container">
        <div className="card card-body">Loading...</div>
      </div>
    );
  }

  // If user is not authenticated, show a login prompt instead of the children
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

  // User is authenticated, render the protected content
  return <>{children}</>;
}
