import { useEffect, useState } from 'react';
import {
  fetchUnreadCount,
  MESSAGES_CHANGED_EVENT,
  UNREAD_POLL_MS,
} from '../api/messages';

/*!
* @brief Polls `GET /api/messages/unread-count` for the navbar badge while signed in.
* Also refreshes when the tab regains focus or a chat marks messages read.
*/
export function useUnreadMessages(enabled: boolean): number {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setCount(0);
      return;
    }

    let cancelled = false;
    async function refresh() {
      if (document.visibilityState === 'hidden') return; // Don't poll from background tabs
      try {
        const res = await fetchUnreadCount();
        if (!cancelled) setCount(res.unreadCount);
      } catch {
        // Keep the last known count on transient errors
      }
    }

    refresh();
    const timer = window.setInterval(refresh, UNREAD_POLL_MS);
    window.addEventListener(MESSAGES_CHANGED_EVENT, refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener(MESSAGES_CHANGED_EVENT, refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [enabled]);

  return count;
}
