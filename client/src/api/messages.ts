import api from './axios';

export const MESSAGE_MAX_LENGTH = 2000;
// On the Messages pages new messages are pushed over Socket.IO (`api/realtime.ts`).
// Polling stays as the fallback: the open chat polls fast, the navbar badge slowly.
export const CHAT_POLL_MS = 4000;
export const UNREAD_POLL_MS = 30000;
// Fired after a thread is read or a message is sent so the navbar badge refreshes immediately
export const MESSAGES_CHANGED_EVENT = 'messages:changed';

export interface MessageUser {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
}

export interface DirectMessageDto {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  createdAt: string;
}

export interface ConversationSummary {
  id: string;
  otherUser: MessageUser | null;
  lastMessage: DirectMessageDto | null;
  lastMessageAt: string;
  unreadCount: number;
}

export interface ThreadResponse {
  conversationId: string | null;
  otherUser: MessageUser;
  messages: DirectMessageDto[]; // Always oldest -> newest
  hasMore: boolean;
  otherLastReadAt: string | null;
}

export interface UnreadCountResponse {
  unreadCount: number;
  conversationsWithUnread: number;
}

export function notifyMessagesChanged(): void {
  window.dispatchEvent(new Event(MESSAGES_CHANGED_EVENT));
}

export async function fetchConversations(): Promise<ConversationSummary[]> {
  const res = await api.get<{ conversations: ConversationSummary[] }>(
    '/messages/conversations'
  );
  return res.data.conversations;
}

export async function fetchUnreadCount(): Promise<UnreadCountResponse> {
  const res = await api.get<UnreadCountResponse>('/messages/unread-count');
  return res.data;
}

export async function fetchThread(
  username: string,
  params: { before?: string; after?: string; limit?: number } = {}
): Promise<ThreadResponse> {
  const res = await api.get<ThreadResponse>(
    `/messages/with/${encodeURIComponent(username)}`,
    { params }
  );
  return res.data;
}

export async function sendDirectMessage(
  username: string,
  body: string
): Promise<DirectMessageDto> {
  const res = await api.post<{ message: DirectMessageDto }>(
    `/messages/with/${encodeURIComponent(username)}`,
    { body }
  );
  return res.data.message;
}
