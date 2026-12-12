import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import {
  fetchUnreadNotificationCount,
  NOTIFICATIONS_CHANGED_EVENT,
  NOTIFICATIONS_POLL_MS,
} from '../../api/notifications';

/*!
* @brief Navbar bell linking to `/notifications`, with the unread count as a badge.
* Refreshes like the Messages badge: on a timer, when the tab regains focus, and after
* notifications are marked read.
*/
export default function NotificationBell() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      if (document.visibilityState === 'hidden') return; // Don't poll from background tabs
      try {
        const unread = await fetchUnreadNotificationCount();
        if (!cancelled) setCount(unread);
      } catch {
        // Keep the last known count on errors
      }
    }

    refresh();
    const timer = window.setInterval(refresh, NOTIFICATIONS_POLL_MS);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  return (
    <Link
      to="/notifications"
      className="btn btn-ghost navbar-notifications"
      title="Notifications"
      aria-label={count > 0 ? `Notifications (${count} unread)` : 'Notifications'}
    >
      <Bell size={18} />
      {count > 0 && <span className="unread-badge">{count > 99 ? '99+' : count}</span>}
    </Link>
  );
}
