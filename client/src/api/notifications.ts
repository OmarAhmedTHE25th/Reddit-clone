import api from './axios';

// The navbar bell polls at the same pace as the Messages badge
export const NOTIFICATIONS_POLL_MS = 30000;
// Fired after notifications are marked read so the bell updates right away
export const NOTIFICATIONS_CHANGED_EVENT = 'notifications:changed';

export type NotificationType = 'POST_REPLY' | 'COMMENT_REPLY';

export interface NotificationItem {
  id: string;
  type: NotificationType;
  readAt: string | null;
  createdAt: string;
  actor: { username: string; displayName: string | null; avatarUrl: string | null };
  post: { id: string; title: string; slug: string; community: { name: string } };
  comment: { id: string; preview: string };
}

export interface NotificationsPage {
  notifications: NotificationItem[];
  nextCursor: string | null;
}

function notifyNotificationsChanged(): void {
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
}

export async function fetchNotifications(cursor?: string | null): Promise<NotificationsPage> {
  const res = await api.get<NotificationsPage>('/notifications', {
    params: cursor ? { cursor } : undefined,
  });
  return res.data;
}

export async function fetchUnreadNotificationCount(): Promise<number> {
  const res = await api.get<{ unreadCount: number }>('/notifications/unread-count');
  return res.data.unreadCount;
}

export async function markNotificationRead(id: string): Promise<void> {
  await api.post(`/notifications/${id}/read`);
  notifyNotificationsChanged();
}

export async function markAllNotificationsRead(): Promise<void> {
  await api.post('/notifications/read-all');
  notifyNotificationsChanged();
}
