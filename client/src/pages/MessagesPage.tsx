import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import {
  fetchConversations,
  MESSAGES_CHANGED_EVENT,
  UNREAD_POLL_MS,
  type ConversationSummary,
} from '../api/messages';
import { useAuth } from '../context/AuthContext';
import UserAvatar from '../components/common/UserAvatar';
import { timeAgo } from '../utils/format';

/*!
* @brief Inbox at `/messages`: every conversation, newest activity first, with unread counts.
* Start a new conversation from any user's profile ("Chat" button).
*/
export default function MessagesPage() {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const list = await fetchConversations();
        if (!cancelled) {
          setConversations(list);
          setError(null);
        }
      } catch {
        if (!cancelled) setError('Could not load your messages.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    const timer = window.setInterval(load, UNREAD_POLL_MS);
    window.addEventListener(MESSAGES_CHANGED_EVENT, load);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener(MESSAGES_CHANGED_EVENT, load);
    };
  }, []);

  return (
    <div className="page-container">
      <div className="card messages-card">
        <div className="messages-header">
          <h1>Messages</h1>
        </div>

        {loading ? (
          <div className="card-body">Loading conversations...</div>
        ) : error ? (
          <div className="card-body">
            <div className="alert alert-error">{error}</div>
          </div>
        ) : conversations.length === 0 ? (
          <div className="empty-state">
            <MessageCircle size={40} color="var(--text-muted)" />
            <h2>No messages yet</h2>
            <p>
              Open someone&apos;s profile and press <strong>Chat</strong> to start a
              conversation.
            </p>
          </div>
        ) : (
          <ul className="conversation-list">
            {conversations.map((c) => {
              const other = c.otherUser;
              if (!other) return null;
              const fromMe = c.lastMessage?.senderId === user?.id;
              return (
                <li key={c.id}>
                  <Link
                    to={`/messages/${other.username}`}
                    className={`conversation-row${c.unreadCount > 0 ? ' unread' : ''}`}
                  >
                    <UserAvatar username={other.username} avatarUrl={other.avatarUrl} size={40} />
                    <div className="conversation-text">
                      <div className="conversation-top">
                        <span className="conversation-name">
                          {other.displayName || other.username}
                          <span className="conversation-handle">u/{other.username}</span>
                        </span>
                        <span className="conversation-time">{timeAgo(c.lastMessageAt)}</span>
                      </div>
                      <div className="conversation-preview">
                        {fromMe && 'You: '}
                        {c.lastMessage?.body}
                      </div>
                    </div>
                    {c.unreadCount > 0 && (
                      <span className="unread-badge" aria-label={`${c.unreadCount} unread`}>
                        {c.unreadCount > 99 ? '99+' : c.unreadCount}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
