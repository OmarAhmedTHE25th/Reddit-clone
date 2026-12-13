import { Prisma } from '@prisma/client';
import prisma from '../config/db.js';
import { HttpError } from '../utils/httpError.js';
import { emitToUsers } from './realtime.service.js';
import type { ThreadQuery } from '../validations/message.validation.js';

const publicUserSelect = {
  id: true,
  username: true,
  displayName: true,
  avatarUrl: true,
} as const;

const messageSelect = {
  id: true,
  conversationId: true,
  senderId: true,
  body: true,
  createdAt: true,
} as const;

// Both users always map to the same key regardless of who starts the conversation
function pairKeyFor(a: string, b: string): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

async function findOtherUser(username: string, viewerId: string) {
  // Case-insensitive to match how `/api/users/:username` resolves profiles
  const other = await prisma.user.findFirst({
    where: { username: { equals: username, mode: 'insensitive' } },
    select: publicUserSelect,
  });
  if (!other) throw new HttpError(404, 'User not found');
  return assertNotSelf(other, viewerId);
}

function assertNotSelf<T extends { id: string }>(user: T, viewerId: string): T {
  if (user.id === viewerId) {
    throw new HttpError(400, 'You cannot message yourself');
  }
  return user;
}

/*!
* @brief Every conversation the viewer is in, newest activity first, with the other user,
* a last-message preview and a per-conversation unread count
*/
export async function listConversations(viewerId: string) {
  const memberships = await prisma.conversationParticipant.findMany({
    where: { userId: viewerId, conversation: { messages: { some: {} } } },
    orderBy: { conversation: { lastMessageAt: 'desc' } },
    take: 100,
    select: {
      lastReadAt: true,
      conversation: {
        select: {
          id: true,
          lastMessageAt: true,
          participants: {
            where: { userId: { not: viewerId } },
            select: { user: { select: publicUserSelect } },
          },
          messages: {
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: 1,
            select: messageSelect,
          },
        },
      },
    },
  });

  const unreadByConversation = await unreadCountsByConversation(viewerId);

  return memberships.map(({ conversation }) => ({
    id: conversation.id,
    otherUser: conversation.participants[0]?.user ?? null,
    lastMessage: conversation.messages[0] ?? null,
    lastMessageAt: conversation.lastMessageAt,
    unreadCount: unreadByConversation.get(conversation.id) ?? 0,
  }));
}

async function unreadCountsByConversation(viewerId: string) {
  const rows = await prisma.$queryRaw<
    Array<{ conversationId: string; count: bigint }>
  >(Prisma.sql`
    SELECT m."conversationId", COUNT(*)::bigint AS count
    FROM "DirectMessage" m
    JOIN "ConversationParticipant" p
      ON p."conversationId" = m."conversationId" AND p."userId" = ${viewerId}
    WHERE m."senderId" <> ${viewerId}
      AND m."createdAt" > p."lastReadAt"
    GROUP BY m."conversationId"
  `);
  return new Map(rows.map((r) => [r.conversationId, Number(r.count)]));
}

/*!
* @brief Total unread messages plus how many conversations contain them (for the navbar badge)
*/
export async function getUnreadCount(viewerId: string) {
  const counts = await unreadCountsByConversation(viewerId);
  let unreadCount = 0;
  for (const value of counts.values()) unreadCount += value;
  return { unreadCount, conversationsWithUnread: counts.size };
}

/*!
* @brief Read the conversation with `username`. Returns an empty thread (conversationId null)
* when the two users have never messaged, so opening a chat never creates rows.
* Loading the latest page or polling for newer messages marks the thread read.
*/
export async function getThread(
  viewerId: string,
  username: string,
  query: ThreadQuery
) {
  const otherUser = await findOtherUser(username, viewerId);
  const conversation = await prisma.conversation.findUnique({
    where: { pairKey: pairKeyFor(viewerId, otherUser.id) },
    select: {
      id: true,
      participants: { select: { userId: true, lastReadAt: true } },
    },
  });

  if (!conversation) {
    return {
      conversationId: null,
      otherUser,
      messages: [],
      hasMore: false,
      otherLastReadAt: null,
    };
  }

  let where: Prisma.DirectMessageWhereInput = { conversationId: conversation.id };
  let ascending = false;

  const anchorId = query.before ?? query.after;
  if (anchorId) {
    const anchor = await prisma.directMessage.findFirst({
      where: { id: anchorId, conversationId: conversation.id },
      select: { id: true, createdAt: true },
    });
    if (!anchor) throw new HttpError(400, 'Unknown message cursor');

    const op = query.before ? 'lt' : 'gt';
    where = {
      conversationId: conversation.id,
      OR: [
        { createdAt: { [op]: anchor.createdAt } },
        { createdAt: anchor.createdAt, id: { [op]: anchor.id } },
      ],
    };
    ascending = Boolean(query.after);
  }

  const direction = ascending ? 'asc' : 'desc';
  const rows = await prisma.directMessage.findMany({
    where,
    orderBy: [{ createdAt: direction }, { id: direction }],
    take: query.limit + 1,
    select: messageSelect,
  });

  const hasMore = rows.length > query.limit;
  const page = rows.slice(0, query.limit);
  const messages = ascending ? page : page.reverse(); // Always oldest -> newest for display

  if (!query.before && messages.length > 0) {
    const advanced = await markRead(conversation.id, viewerId, messages[messages.length - 1].createdAt);
    if (advanced) {
      // Lets the other user's open chat update its "Seen" marker right away
      emitToUsers([otherUser.id], {
        type: 'dm:read',
        conversationId: conversation.id,
        readerId: viewerId,
      });
    }
  }

  const otherParticipant = conversation.participants.find(
    (p) => p.userId === otherUser.id
  );

  return {
    conversationId: conversation.id,
    otherUser,
    messages,
    // For `after` polls this means "more new messages waiting"; for history it means older pages exist
    hasMore,
    otherLastReadAt: otherParticipant?.lastReadAt ?? null,
  };
}

// Returns true when the read marker actually moved
async function markRead(conversationId: string, userId: string, upTo: Date) {
  // Only ever move the read marker forward
  const result = await prisma.conversationParticipant.updateMany({
    where: { conversationId, userId, lastReadAt: { lt: upTo } },
    data: { lastReadAt: upTo },
  });
  return result.count > 0;
}

async function getOrCreateConversationId(viewerId: string, otherId: string) {
  const pairKey = pairKeyFor(viewerId, otherId);
  const existing = await prisma.conversation.findUnique({
    where: { pairKey },
    select: { id: true },
  });
  if (existing) return existing.id;

  try {
    const created = await prisma.conversation.create({
      data: {
        pairKey,
        participants: {
          create: [{ userId: viewerId }, { userId: otherId }],
        },
      },
      select: { id: true },
    });
    return created.id;
  } catch (error) {
    // Both users hit "send" at the same moment: the other request won the unique pairKey
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      const winner = await prisma.conversation.findUniqueOrThrow({
        where: { pairKey },
        select: { id: true },
      });
      return winner.id;
    }
    throw error;
  }
}

/*!
* @brief Send a message to `username`, creating the conversation on first contact
*/
export async function sendMessage(viewerId: string, username: string, body: string) {
  const otherUser = await findOtherUser(username, viewerId);
  const conversationId = await getOrCreateConversationId(viewerId, otherUser.id);

  const message = await prisma.$transaction(async (tx) => {
    const created = await tx.directMessage.create({
      data: { conversationId, senderId: viewerId, body },
      select: messageSelect,
    });
    await tx.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: created.createdAt },
    });
    // Sending implies the sender has seen everything up to their own message
    await tx.conversationParticipant.updateMany({
      where: { conversationId, userId: viewerId, lastReadAt: { lt: created.createdAt } },
      data: { lastReadAt: created.createdAt },
    });
    return created;
  });

  // Both sides: the recipient's chat, inbox and badge, plus the sender's other open tabs
  emitToUsers([viewerId, otherUser.id], {
    type: 'dm:message',
    conversationId,
    senderId: viewerId,
    recipientId: otherUser.id,
  });

  return { message, otherUser };
}
