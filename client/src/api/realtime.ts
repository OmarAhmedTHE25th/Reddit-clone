import { io, type Socket } from 'socket.io-client';
import { notifyMessagesChanged } from './messages';

// Window event, same pattern as `MESSAGES_CHANGED_EVENT`
export const REALTIME_EVENT = 'messages:realtime';

// What the server pushes. They only say "something changed"; pages refetch over HTTP.
export type RealtimeEvent =
  | { type: 'dm:message'; conversationId: string; senderId: string; recipientId: string }
  | { type: 'dm:read'; conversationId: string; readerId: string }
  | { type: 'resync' }; // Sent locally after (re)connecting, to catch up on anything missed

let socket: Socket | null = null;
let wanted = false;

function emit(event: RealtimeEvent): void {
  window.dispatchEvent(new CustomEvent<RealtimeEvent>(REALTIME_EVENT, { detail: event }));
}

function getSocket(): Socket {
  if (socket) return socket;

  socket = io(import.meta.env.VITE_SOCKET_URL || undefined, {
    path: '/api/socket.io',
    transports: ['websocket'], // The server only speaks WebSocket (no long-polling on Vercel)
    autoConnect: false,
    // Read the token on every (re)connect so a fresh login is picked up
    auth: (cb) => cb({ token: localStorage.getItem('authToken') }),
    reconnectionDelayMax: 30000, // Vercel closes sockets at the function's max duration; reconnect with backoff
  });

  socket.on('connect', () => {
    emit({ type: 'resync' });
    notifyMessagesChanged(); // Inbox + navbar badge
  });
  socket.on('dm:message', (payload: Omit<Extract<RealtimeEvent, { type: 'dm:message' }>, 'type'>) => {
    emit({ type: 'dm:message', ...payload });
    notifyMessagesChanged();
  });
  socket.on('dm:read', (payload: Omit<Extract<RealtimeEvent, { type: 'dm:read' }>, 'type'>) => {
    emit({ type: 'dm:read', ...payload });
  });

  return socket;
}

// Background tabs don't hold a socket (same rule as polling): an open socket keeps a
// server instance alive, which counts against the hosting plan. Reconnect when the tab is back.
document.addEventListener('visibilitychange', () => {
  if (!wanted) return;
  if (document.visibilityState === 'hidden') {
    getSocket().disconnect();
  } else {
    getSocket().connect();
  }
});

/*!
* @brief Open the DM socket for the signed-in user (no-op if already open).
* Falls back silently: if it never connects, pages keep polling as before.
*/
export function startRealtime(): void {
  if (wanted) return;
  wanted = true;
  if (document.visibilityState !== 'hidden') getSocket().connect();
}

export function stopRealtime(): void {
  wanted = false;
  socket?.disconnect();
}
