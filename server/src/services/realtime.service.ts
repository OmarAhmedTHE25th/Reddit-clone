import type { Server as HttpServer } from 'node:http';
import { createAdapter } from '@socket.io/redis-adapter';
import { Redis } from 'ioredis';
import { Server } from 'socket.io';
import prisma from '../config/db.js';
import { verifyAuthToken } from '../utils/jwt.js';

// Events pushed to the browser. They only say "something changed"; the client then
// fetches over HTTP, so read-marking and ordering stay in one place.
export type RealtimeEvent =
  | { type: 'dm:message'; conversationId: string; senderId: string; recipientId: string }
  | { type: 'dm:read'; conversationId: string; readerId: string };

export const SOCKET_PATH = '/api/socket.io';

let io: Server | null = null;

// Every socket joins a room named after its user, so emitting to a user reaches all their tabs
const userRoom = (userId: string) => `user:${userId}`;

async function authenticate(token: unknown): Promise<string | null> {
  if (typeof token !== 'string') return null;
  try {
    const payload = verifyAuthToken(token);
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true },
    });
    return user?.id ?? null; // Same rule as `requireAuth`: deleted accounts are rejected
  } catch {
    return null; // Bad signature or expired token
  }
}

// ioredis reports every failed reconnect; log once per outage instead of every few seconds
function logRedisErrors(client: Redis): void {
  let reported = false;
  client.on('error', (err: NodeJS.ErrnoException) => {
    if (reported) return;
    reported = true;
    console.error('[realtime] Redis unavailable:', err.code ?? err.message);
  });
  client.on('ready', () => {
    reported = false;
  });
}

/*!
* @brief Start Socket.IO on the API's own HTTP server at `SOCKET_PATH`
*/
export function attachRealtime(server: HttpServer, clientOrigin: string): void {
  io = new Server(server, {
    path: SOCKET_PATH,
    // WebSocket only: Vercel functions can't serve Socket.IO's HTTP long-polling fallback
    transports: ['websocket'],
    cors: { origin: clientOrigin, credentials: true },
  });

  // Optional: with several server instances (e.g. on Vercel), Redis relays emits between them.
  // Without `REDIS_URL` events only reach sockets on the same instance; the client's polling covers the rest.
  const redisUrl = process.env.REDIS_URL;
  if (redisUrl) {
    const pub = new Redis(redisUrl, { maxRetriesPerRequest: 2 });
    // The subscriber waits for Redis instead of failing, and resubscribes when it's back
    const sub = pub.duplicate({ maxRetriesPerRequest: null });
    logRedisErrors(pub);
    logRedisErrors(sub);

    // The adapter doesn't catch failed publishes, and an unhandled rejection would crash the
    // whole API while Redis is down. A missed push is fine (clients also poll), so just log it.
    const publish = pub.publish.bind(pub);
    pub.publish = ((channel: string | Buffer, message: string | Buffer) =>
      publish(channel, message).catch((err: Error) => {
        console.error('[realtime] Redis publish failed:', err.message);
        return 0;
      })) as typeof pub.publish;

    io.adapter(createAdapter(pub, sub));
  }

  // The client sends its JWT in the handshake `auth` payload: browsers can't set headers
  // on a WebSocket, and a token in the URL would end up in logs
  io.use(async (socket, next) => {
    const userId = await authenticate(socket.handshake.auth?.token);
    if (!userId) {
      next(new Error('unauthorized'));
      return;
    }
    socket.data.userId = userId;
    next();
  });

  io.on('connection', (socket) => {
    void socket.join(userRoom(socket.data.userId as string));
  });
}

/*!
* @brief Push an event to every open socket of the given users, on any server instance.
* Fire and forget: a missed push just means the client picks the change up on its next poll.
*/
export function emitToUsers(userIds: string[], event: RealtimeEvent): void {
  if (!io) return;
  const { type, ...payload } = event;
  io.to(userIds.map(userRoom)).emit(type, payload);
}
