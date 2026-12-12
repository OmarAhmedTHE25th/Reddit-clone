import { useEffect } from 'react';
import { startRealtime, stopRealtime } from '../api/realtime';

/*!
* @brief Keep the DM socket open while `enabled` (signed in and on a Messages page).
* Scoped to those pages on purpose: an open socket keeps a server instance running.
*/
export function useRealtimeMessages(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    startRealtime();
    return () => stopRealtime();
  }, [enabled]);
}
