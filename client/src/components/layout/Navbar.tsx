import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Search, Settings, LogOut, MessageCircle, User as UserIcon } from 'lucide-react';
import api, { AuthUser } from '../../api/axios';
import { fetchCommunities, type CommunitySummary } from '../../api/posts';
import { useAuth } from '../../context/AuthContext';
import UserAvatar from '../common/UserAvatar';
import CommunityIcon from '../common/CommunityIcon';
import NotificationBell from './NotificationBell';
import { useUnreadMessages } from '../../hooks/useUnreadMessages';
import { useRealtimeMessages } from '../../hooks/useRealtimeMessages';

export default function Navbar() {
  const { user, isAuthenticated, isLoading, openAuthModal, logout } = useAuth();
  const navigate = useNavigate();
  const unreadMessages = useUnreadMessages(isAuthenticated);
  const { pathname } = useLocation();
  // Live DMs only while the inbox or a chat is open; other pages keep the 30s badge poll
  useRealtimeMessages(isAuthenticated && pathname.startsWith('/messages'));

  const [query, setQuery] = useState('');
  const [communityResults, setCommunityResults] = useState<CommunitySummary[]>([]);
  const [userResults, setUserResults] = useState<AuthUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounced live search across both communities and users
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setCommunityResults([]);
      setUserResults([]);
      setSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setSearching(true);
        const [communities, usersRes] = await Promise.all([
          fetchCommunities(trimmed, 4),
          api.get<{ users: AuthUser[] }>('/users/search', {
            params: { q: trimmed, limit: 4 },
          }),
        ]);
        setCommunityResults(communities);
        setUserResults(usersRes.data.users);
      } catch {
        setCommunityResults([]);
        setUserResults([]);
      } finally {
        setSearching(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [query]);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setShowDropdown(false);
    navigate(`/search?q=${encodeURIComponent(trimmed)}`);
  }

  async function handleLogout() {
    logout();
    navigate('/');
  }

  const hasDropdownResults =
    communityResults.length > 0 || userResults.length > 0;

  return (
    <header className="navbar">
      <Link to="/" className="navbar-brand">
        <span className="navbar-logo-dot">r</span>
        <span>reddit</span>
      </Link>

      <div className="search-wrapper" ref={searchRef}>
        <form onSubmit={handleSearchSubmit} className="search-input-box">
          <Search size={18} color="var(--text-secondary)" />
          <input
            type="search"
            placeholder="Search Reddit (communities, posts, users)..."
            value={query}
            onFocus={() => setShowDropdown(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setShowDropdown(true);
            }}
            aria-label="Search communities, posts, and users"
          />
        </form>

        {showDropdown && query.trim().length > 0 && (
          <div className="search-dropdown">
            {searching ? (
              <div style={{ padding: '12px 14px', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                Searching...
              </div>
            ) : !hasDropdownResults ? (
              <div style={{ padding: '12px 14px', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                No communities or users found for &ldquo;{query.trim()}&rdquo;
              </div>
            ) : (
              <>
                {communityResults.length > 0 && (
                  <>
                    <div
                      style={{
                        padding: '8px 14px 4px',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      Communities
                    </div>
                    {communityResults.map((c) => (
                      <div
                        key={c.id}
                        className="search-dropdown-item"
                        onClick={() => {
                          setShowDropdown(false);
                          setQuery('');
                          navigate(`/r/${c.name}`);
                        }}
                      >
                        <CommunityIcon
                          name={c.name}
                          iconUrl={c.iconUrl ?? null}
                          size={32}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                            r/{c.name}
                          </div>
                          {typeof c.memberCount === 'number' && (
                            <div
                              style={{
                                fontSize: '0.8rem',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              {c.memberCount}{' '}
                              {c.memberCount === 1 ? 'member' : 'members'}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </>
                )}

                {userResults.length > 0 && (
                  <>
                    <div
                      style={{
                        padding: '8px 14px 4px',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        color: 'var(--text-secondary)',
                        borderTop:
                          communityResults.length > 0
                            ? '1px solid var(--border-color)'
                            : 'none',
                      }}
                    >
                      People
                    </div>
                    {userResults.map((u) => (
                      <div
                        key={u.id}
                        className="search-dropdown-item"
                        onClick={() => {
                          setShowDropdown(false);
                          setQuery('');
                          navigate(`/u/${u.username}`);
                        }}
                      >
                        <UserAvatar username={u.username} avatarUrl={u.avatarUrl} size={32} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                            u/{u.username}
                          </div>
                          {u.displayName && (
                            <div
                              style={{
                                fontSize: '0.8rem',
                                color: 'var(--text-secondary)',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {u.displayName}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </>
                )}

                <button
                  type="button"
                  onClick={handleSearchSubmit}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    border: 'none',
                    borderTop: '1px solid var(--border-color)',
                    background: 'var(--bg-subtle)',
                    color: 'var(--reddit-blue)',
                    fontWeight: 600,
                    fontSize: '0.85rem',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  View all results for &ldquo;{query.trim()}&rdquo; →
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <nav className="navbar-actions">
        {isLoading ? (
          <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Loading...
          </span>
        ) : isAuthenticated && user ? (
          <>
            <Link
              to={`/u/${user.username}`}
              className="btn btn-secondary"
              style={{ padding: '5px 12px' }}
              title="View Profile"
            >
              <UserAvatar username={user.username} avatarUrl={user.avatarUrl} size={24} />
              <span>u/{user.username}</span>
            </Link>
            <Link to="/submit" className="btn btn-primary navbar-create">
              Create
            </Link>
            <Link
              to="/messages"
              className="btn btn-ghost navbar-messages"
              title="Messages"
              aria-label={
                unreadMessages > 0 ? `Messages (${unreadMessages} unread)` : 'Messages'
              }
            >
              <MessageCircle size={18} />
              {unreadMessages > 0 && (
                <span className="unread-badge">
                  {unreadMessages > 99 ? '99+' : unreadMessages}
                </span>
              )}
            </Link>
            <NotificationBell />
            <Link
              to="/settings"
              className="btn btn-ghost"
              title="User Settings"
              aria-label="User Settings"
            >
              <Settings size={18} />
            </Link>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={handleLogout}
              title="Log Out"
              aria-label="Log Out"
            >
              <LogOut size={18} />
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => openAuthModal('register')}
            >
              <UserIcon size={16} />
              Sign Up
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => openAuthModal('login')}
            >
              Log In
            </button>
          </>
        )}
      </nav>
    </header>
  );
}
