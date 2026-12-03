import { useCallback } from 'react';
import { useAuth } from '../context/AuthContext.tsx';

export function useAuthAction() {
  const { isAuthenticated, openAuthModal } = useAuth();

  /**
   * Guards an action by checking authentication status.
   * If authenticated, it executes the action.
   * If not, it opens the login modal instead of executing the action.
   */
  return useCallback(
    function runIfAuthenticated(action: () => void | Promise<void>) {
      if (!isAuthenticated) {
        // User not logged in, prompt them to login
        openAuthModal('login');
        return;
      }

      // User is logged in, proceed with the original action
      void action();
    },
    [isAuthenticated, openAuthModal]
  );
}
