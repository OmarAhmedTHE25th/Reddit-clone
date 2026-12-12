import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItem,
} from '../api/notifications';
import UserAvatar from '../components/common/UserAvatar';
import { timeAgo } from '../utils/format';

/*!
* @brief Notifications at `/notifications`: comments on your posts and replies to your comments,
* newest first. Opening one marks it read.
*/
export default function NotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchNotifications()
      .then((page) => {
        if (cancelled) return;
        setItems(page.notifications);
        setNextCursor(page.nextCursor);
      })
      .catch(() => {
        if (!cancelled) setError('Could not load your notifications.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function loadMore() {
    if (!nextCursor) return;
    setLoadingMore(true);
    try {
      const page = await fetchNotifications(nextCursor);
      setItems((prev) => [...prev, ...page.notifications]);
      setNextCursor(page.nextCursor);
    } catch {
      setError('Could not load more notifications.');
    } finally {
      setLoadingMore(false);
    }
  }

  function open(notification: NotificationItem) {
    if (notification.readAt) return;
    const now = new Date().toISOString();
    setItems((prev) => prev.map((n) => (n.id === notification.id ? { ...n, readAt: now } : n)));
    // The link navigates right away (or opens a new tab); marking read finishes in the background
    markNotificationRead(notification.id).catch(() => {});
  }

  async function markAllRead() {
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      const now = new Date().toISOString();
      setItems((prev) => prev.map((n) => (n.readAt ? n : { ...n, readAt: now })));
    } catch {
      setError('Could not mark your notifications as read.');
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <div className="page-container">
      <div className="card notifications-card">
        <div className="notifications-header">
          <h1>Notifications</h1>
          {items.length > 0 && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={markAllRead}
              // Unread ones may still be on pages that aren't loaded yet
              disabled={markingAll || (!nextCursor && items.every((n) => n.readAt))}
            >
              Mark all as read
            </button>
          )}
        </div>

        {error && (
          <div className="card-body">
            <div className="alert alert-error">{error}</div>
          </div>
        )}

        {loading ? (
          <div className="card-body">Loading notifications...</div>
        ) : items.length === 0 ? (
          !error && (
            <div className="empty-state">
              <Bell size={40} color="var(--text-muted)" />
              <h2>No notifications yet</h2>
              <p>When someone comments on your posts or replies to your comments, it shows up here.</p>
            </div>
          )
        ) : (
          <>
            <ul className="notification-list">
              {items.map((n) => (
                <li key={n.id}>
                  <Link
                    to={`/r/${n.post.community.name}/comments/${n.post.id}/${n.post.slug}`}
                    className={`notification-row${n.readAt ? '' : ' unread'}`}
                    onClick={() => open(n)}
                  >
                    <UserAvatar username={n.actor.username} avatarUrl={n.actor.avatarUrl} size={36} />
                    <div className="notification-text">
                      <div className="notification-title">
                        <strong>u/{n.actor.username}</strong>
                        {n.type === 'COMMENT_REPLY'
                          ? ' replied to your comment in '
                          : ' commented on your post in '}
                        <strong>r/{n.post.community.name}</strong>
                        <span className="notification-time"> · {timeAgo(n.createdAt)}</span>
                      </div>
                      <div className="notification-post">{n.post.title}</div>
                      <div className="notification-preview">{n.comment.preview}</div>
                    </div>
                    {!n.readAt && <span className="notification-dot" aria-label="Unread" />}
                  </Link>
                </li>
              ))}
            </ul>
            {nextCursor && (
              <div className="notifications-more">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={loadMore}
                  disabled={loadingMore}
                >
                  {loadingMore ? 'Loading...' : 'Load more'}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
