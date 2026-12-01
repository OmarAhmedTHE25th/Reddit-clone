import { useCallback } from 'react';
import { useAuth } from '../context/AuthContext.tsx';

export function useAuthAction() {
  const { isAuthenticated, openAuthModal } = useAuth();

  return useCallback(
    function runIfAuthenticated(action: () => void | Promise<void>) {
      if (!isAuthenticated) {
        openAuthModal('login');
        return;
      }

      void action();
    },
    [isAuthenticated, openAuthModal]
  );
}
