import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Send } from 'lucide-react';
import { AxiosError } from 'axios';
import {
  CHAT_POLL_MS,
  fetchThread,
  MESSAGE_MAX_LENGTH,
  notifyMessagesChanged,
  sendDirectMessage,
  type DirectMessageDto,
  type MessageUser,
} from '../api/messages';
import { REALTIME_EVENT, type RealtimeEvent } from '../api/realtime';
import { useAuth } from '../context/AuthContext';
import UserAvatar from '../components/common/UserAvatar';
import { formatFullDate } from '../utils/format';

function errorMessage(err: unknown, fallback: string): string {
  const axiosErr = err as AxiosError<{ error?: string; details?: Array<{ message: string }> }>;
  return (
    axiosErr.response?.data?.details?.[0]?.message ||
    axiosErr.response?.data?.error ||
    fallback
  );
}

// Merge new messages into the list, dropping duplicates (a poll can race a send)
function mergeMessages(
  current: DirectMessageDto[],
  incoming: DirectMessageDto[]
): DirectMessageDto[] {
  const seen = new Set(current.map((m) => m.id));
  const fresh = incoming.filter((m) => !seen.has(m.id));
  return fresh.length === 0 ? current : [...current, ...fresh];
}

/*!
* @brief One-to-one chat at `/messages/:username`. New messages and read receipts are pushed
* over the DM WebSocket, and the page still polls every few seconds in case a push is missed.
* The conversation is created on the server when the first message is sent.
*/
export default function ChatPage() {
  const { username = '' } = useParams<{ username: string }>();
  const { user } = useAuth();

  const [otherUser, setOtherUser] = useState<MessageUser | null>(null);
  const [messages, setMessages] = useState<DirectMessageDto[]>([]);
  const [hasOlder, setHasOlder] = useState(false);
  const [otherLastReadAt, setOtherLastReadAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const listRef = useRef<HTMLDivElement>(null);
  const messagesRef = useRef<DirectMessageDto[]>([]);
  messagesRef.current = messages;
  const stickToBottom = useRef(true); // Only auto-scroll when the reader is already at the bottom
  const preserveScrollFrom = useRef<number | null>(null);

  // Initial load whenever the other user changes
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setMessages([]);
    setOtherUser(null);
    stickToBottom.current = true;

    fetchThread(username)
      .then((thread) => {
        if (cancelled) return;
        setOtherUser(thread.otherUser);
        setMessages(thread.messages);
        setHasOlder(thread.hasMore);
        setOtherLastReadAt(thread.otherLastReadAt);
        notifyMessagesChanged(); // Thread was marked read
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, 'Could not load this conversation.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [username]);

  // Poll for messages newer than the last one we have
  const poll = useCallback(async () => {
    if (document.visibilityState === 'hidden') return;
    const last = messagesRef.current[messagesRef.current.length - 1];
    try {
      const thread = await fetchThread(username, last ? { after: last.id, limit: 100 } : {});
      setOtherLastReadAt(thread.otherLastReadAt);
      if (thread.messages.length > 0) {
        setMessages((current) => mergeMessages(current, thread.messages));
        notifyMessagesChanged();
      }
    } catch {
      // Ignore transient poll failures; the next tick retries
    }
  }, [username]);

  useEffect(() => {
    if (loading || error) return;
    const timer = window.setInterval(poll, CHAT_POLL_MS);
    document.addEventListener('visibilitychange', poll);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [loading, error, poll]);

  // Fetch right away when the server says this conversation changed (new message or "Seen")
  const otherUserId = otherUser?.id;
  useEffect(() => {
    if (loading || error || !otherUserId) return;
    function onRealtime(e: Event) {
      const event = (e as CustomEvent<RealtimeEvent>).detail;
      const involvesThisChat =
        event.type === 'resync' ||
        (event.type === 'dm:message' &&
          (event.senderId === otherUserId || event.recipientId === otherUserId)) ||
        (event.type === 'dm:read' && event.readerId === otherUserId);
      if (involvesThisChat) void poll();
    }
    window.addEventListener(REALTIME_EVENT, onRealtime);
    return () => window.removeEventListener(REALTIME_EVENT, onRealtime);
  }, [loading, error, otherUserId, poll]);

  // Keep the view pinned to the newest message, or keep position when older ones are prepended
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (preserveScrollFrom.current !== null) {
      el.scrollTop = el.scrollHeight - preserveScrollFrom.current;
      preserveScrollFrom.current = null;
    } else if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  function handleScroll() {
    const el = listRef.current;
    if (!el) return;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }

  async function loadOlder() {
    const first = messages[0];
    if (!first || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const thread = await fetchThread(username, { before: first.id });
      const el = listRef.current;
      preserveScrollFrom.current = el ? el.scrollHeight - el.scrollTop : null;
      setMessages((current) => [...thread.messages, ...current]);
      setHasOlder(thread.hasMore);
    } catch {
      setSendError('Could not load older messages.');
    } finally {
      setLoadingOlder(false);
    }
  }

  async function handleSend(e?: React.FormEvent) {
    e?.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;

    setSending(true);
    setSendError(null);
    try {
      const message = await sendDirectMessage(username, body);
      stickToBottom.current = true;
      setMessages((current) => mergeMessages(current, [message]));
      setDraft('');
      notifyMessagesChanged();
    } catch (err) {
      setSendError(errorMessage(err, 'Message failed to send.'));
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends, Shift+Enter adds a new line
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSend();
    }
  }

  if (loading) {
    return (
      <div className="page-container">
        <div className="card card-body">Loading conversation...</div>
      </div>
    );
  }

  if (error || !otherUser) {
    return (
      <div className="page-container">
        <div className="card card-body" style={{ textAlign: 'center', padding: '48px 20px' }}>
          <h2 style={{ margin: '0 0 8px' }}>Can&apos;t open this chat</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '20px' }}>{error}</p>
          <Link to="/messages" className="btn btn-primary">
            Back to Messages
          </Link>
        </div>
      </div>
    );
  }

  // The newest message I sent that the other user has read gets a "Seen" marker
  const lastSeenId = otherLastReadAt
    ? [...messages]
        .reverse()
        .find((m) => m.senderId === user?.id && m.createdAt <= otherLastReadAt)?.id
    : undefined;

  return (
    <div className="page-container">
      <div className="card chat-card">
        <div className="chat-header">
          <Link to="/messages" className="btn btn-ghost" aria-label="Back to Messages">
            <ArrowLeft size={18} />
          </Link>
          <Link to={`/u/${otherUser.username}`} className="chat-header-user">
            <UserAvatar username={otherUser.username} avatarUrl={otherUser.avatarUrl} size={32} />
            <div>
              <div className="chat-header-name">{otherUser.displayName || otherUser.username}</div>
              <div className="chat-header-handle">u/{otherUser.username}</div>
            </div>
          </Link>
        </div>

        <div className="chat-messages" ref={listRef} onScroll={handleScroll}>
          {hasOlder && (
            <button
              type="button"
              className="btn btn-secondary chat-load-older"
              onClick={loadOlder}
              disabled={loadingOlder}
            >
              {loadingOlder ? 'Loading...' : 'Load older messages'}
            </button>
          )}

          {messages.length === 0 ? (
            <div className="empty-state">
              <UserAvatar username={otherUser.username} avatarUrl={otherUser.avatarUrl} size={56} />
              <h2>Start a conversation with u/{otherUser.username}</h2>
              <p>Messages are private between the two of you.</p>
            </div>
          ) : (
            messages.map((m) => {
              const mine = m.senderId === user?.id;
              return (
                <div key={m.id} className={`chat-row${mine ? ' mine' : ''}`}>
                  <div className="chat-bubble" title={formatFullDate(m.createdAt)}>
                    {m.body}
                  </div>
                  {m.id === lastSeenId && <div className="chat-seen">Seen</div>}
                </div>
              );
            })
          )}
        </div>

        <form className="chat-composer" onSubmit={handleSend}>
          {sendError && <div className="form-error chat-send-error">{sendError}</div>}
          <div className="chat-composer-row">
            <textarea
              className="form-textarea chat-input"
              placeholder={`Message u/${otherUser.username}`}
              value={draft}
              maxLength={MESSAGE_MAX_LENGTH}
              rows={1}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleKeyDown}
              aria-label="Message"
            />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={sending || draft.trim().length === 0}
              aria-label="Send message"
            >
              <Send size={16} />
            </button>
          </div>
          {draft.length > MESSAGE_MAX_LENGTH - 200 && (
            <div className="chat-counter">
              {draft.length}/{MESSAGE_MAX_LENGTH}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
