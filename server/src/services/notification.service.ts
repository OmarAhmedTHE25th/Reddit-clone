import { Prisma, type NotificationType } from '@prisma/client';
import prisma from '../config/db.js';
import { decodeCursor, encodeCursor } from '../utils/cursor.js';
import { HttpError } from '../utils/httpError.js';
import type { NotificationsQuery } from '../validations/notification.validation.js';

// Notifications whose post or comment was later deleted or removed are hidden
const visible = {
  post: { status: 'ACTIVE' },
  comment: { status: 'ACTIVE' },
} satisfies Prisma.NotificationWhereInput;

/*!
* @brief Tell the author of the post or comment that someone replied.
* Runs after the comment is saved and never throws, so a failure here can't fail the comment.
*/
export async function notifyReply(input: {
  userId: string; // Author of what was replied to
  actorId: string;
  type: NotificationType;
  postId: string;
  commentId: string;
}): Promise<void> {
  if (input.userId === input.actorId) return; // No notification for replying to yourself
  try {
    await prisma.notification.create({ data: input });
  } catch (error) {
    console.error('[notifications] Could not create a notification:', error);
  }
}

/*!
* @brief Newest first, keyset-paginated on (createdAt, id) like the feeds
*/
export async function listNotifications(userId: string, query: NotificationsQuery) {
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;
  if (
    query.cursor &&
    (cursor?.sort !== 'notifications' || Number.isNaN(Date.parse(cursor.t)))
  ) {
    throw new HttpError(400, 'Invalid cursor');
  }

  const rows = await prisma.notification.findMany({
    where: {
      userId,
      ...visible,
      ...(cursor && {
        OR: [
          { createdAt: { lt: new Date(cursor.t) } },
          { createdAt: new Date(cursor.t), id: { lt: cursor.id } },
        ],
      }),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: query.limit + 1, // One extra row tells us whether there's another page
    select: {
      id: true,
      type: true,
      readAt: true,
      createdAt: true,
      actor: { select: { username: true, displayName: true, avatarUrl: true } },
      post: {
        select: { id: true, title: true, slug: true, community: { select: { name: true } } },
      },
      comment: { select: { id: true, body: true } },
    },
  });

  const page = rows.slice(0, query.limit);
  const last = page[page.length - 1];
  return {
    notifications: page.map(({ comment, ...notification }) => ({
      ...notification,
      comment: { id: comment.id, preview: comment.body.slice(0, 200) },
    })),
    nextCursor:
      rows.length > query.limit && last
        ? encodeCursor({ v: 1, sort: 'notifications', t: last.createdAt.toISOString(), id: last.id })
        : null,
  };
}

export async function getUnreadNotificationCount(userId: string) {
  const unreadCount = await prisma.notification.count({
    where: { userId, readAt: null, ...visible },
  });
  return { unreadCount };
}

export async function markNotificationRead(userId: string, id: string): Promise<void> {
  const result = await prisma.notification.updateMany({
    where: { id, userId, readAt: null },
    data: { readAt: new Date() },
  });
  if (result.count > 0) return;

  // Nothing changed: either it was already read, or it isn't this user's
  const exists = await prisma.notification.findFirst({
    where: { id, userId },
    select: { id: true },
  });
  if (!exists) throw new HttpError(404, 'Notification not found');
}

export async function markAllNotificationsRead(userId: string) {
  const result = await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
  return { updated: result.count };
}
