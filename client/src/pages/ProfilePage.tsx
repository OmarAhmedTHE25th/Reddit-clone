import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowBigUp, Bookmark, Calendar, Edit3, MessageCircle, MessageSquare, FileText, Trash2, Users } from 'lucide-react';
import { AxiosError } from 'axios';
import api, { PublicProfileUser } from '../api/axios';
import { fetchSavedPosts, fetchUserPosts, type PostDto } from '../api/posts';
import {
  deleteComment,
  fetchUserComments,
  type UserCommentDto,
} from '../api/comments';
import UserAvatar from '../components/common/UserAvatar';
import CommunityIcon from '../components/common/CommunityIcon';
import PostCard from '../components/feed/PostCard';
import { useAuth } from '../context/AuthContext';
import { timeAgo } from '../utils/format';

type ProfileTab = 'overview' | 'posts' | 'comments' | 'saved';

/*!
* @brief Public Reddit-style user profile page mounted at `/u/:username`
*
* Loads profile metadata (`/api/users/:username`) and cursor-paginated user posts
* (`/api/users/:username/posts`) independently so the sidebar renders even if the posts request fails.
* When the caller's JWT matches the profile being viewed, `profile.isOwnProfile` is `true`
* and the "Edit Profile" shortcut to `/settings` is revealed.
*/
export default function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const navigate = useNavigate();
  const { isAuthenticated, openAuthModal } = useAuth();
  const [profile, setProfile] = useState<PublicProfileUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ProfileTab>('overview');

  // Cursor-paginated posts authored by this user
  const [posts, setPosts] = useState<PostDto[]>([]);
  const [postsCursor, setPostsCursor] = useState<string | null>(null);
  const [postsLoading, setPostsLoading] = useState(true);
  const [postsError, setPostsError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  // Cursor-paginated comments authored by this user
  const [comments, setComments] = useState<UserCommentDto[]>([]);
  const [commentsCursor, setCommentsCursor] = useState<string | null>(null);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [loadingMoreComments, setLoadingMoreComments] = useState(false);

  // The viewer's own bookmarks. Only shown on their own profile, loaded on first open of the tab.
  const [savedPosts, setSavedPosts] = useState<PostDto[]>([]);
  const [savedCursor, setSavedCursor] = useState<string | null>(null);
  const [savedLoaded, setSavedLoaded] = useState(false);
  const [savedLoading, setSavedLoading] = useState(false);
  const [savedError, setSavedError] = useState<string | null>(null);

  // Fetch profile metadata whenever the `:username` route parameter changes
  useEffect(() => {
    if (!username) return;

    let isMounted = true; // Guard against stale responses updating state after navigation
    async function loadProfile() {
      try {
        setLoading(true);
        setError(null);
        // `api` attaches the Bearer token automatically when signed in so `optionalAuth` computes `isOwnProfile`
        const res = await api.get<{ user: PublicProfileUser }>(
          `/users/${encodeURIComponent(username!)}`
        );
        if (isMounted) {
          setProfile(res.data.user);
        }
      } catch (err) {
        if (isMounted) {
          const axiosErr = err as AxiosError<{ error?: string }>;
          setError(
            axiosErr.response?.data?.error || 'Could not load user profile'
          );
          setProfile(null);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadProfile();
    return () => {
      isMounted = false;
    };
  }, [username]);

  // Reset the tab and the saved list when moving to another profile
  useEffect(() => {
    setActiveTab('overview');
    setSavedPosts([]);
    setSavedCursor(null);
    setSavedLoaded(false);
    setSavedError(null);
  }, [username]);

  const isOwnProfile = Boolean(profile?.isOwnProfile);

  // Fetch bookmarks the first time the Saved tab is opened
  useEffect(() => {
    if (activeTab !== 'saved' || !isOwnProfile || savedLoaded) return;

    let isMounted = true;
    setSavedLoading(true);
    setSavedError(null);
    fetchSavedPosts({ limit: 25 })
      .then((page) => {
        if (!isMounted) return;
        setSavedPosts(page.items);
        setSavedCursor(page.nextCursor);
        setSavedLoaded(true);
      })
      .catch(() => {
        if (isMounted) setSavedError('Could not load saved posts.');
      })
      .finally(() => {
        if (isMounted) setSavedLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [activeTab, isOwnProfile, savedLoaded]);

  async function loadMoreSaved() {
    if (!savedCursor || savedLoading) return;
    setSavedLoading(true);
    try {
      const page = await fetchSavedPosts({ cursor: savedCursor, limit: 25 });
      setSavedPosts((previous) => {
        const seen = new Set(previous.map((post) => post.id));
        return [...previous, ...page.items.filter((post) => !seen.has(post.id))];
      });
      setSavedCursor(page.nextCursor);
    } catch {
      setSavedError('Could not load more saved posts.');
    } finally {
      setSavedLoading(false);
    }
  }

  // Load the first page of this user's posts sorted newest-first
  useEffect(() => {
    if (!username) return;

    let isMounted = true;
    setPosts([]);
    setPostsCursor(null);
    setPostsError(null);
    setPostsLoading(true);

    fetchUserPosts(username, { sort: 'new', limit: 25 })
      .then((page) => {
        if (!isMounted) return;
        setPosts(page.items);
        setPostsCursor(page.nextCursor);
      })
      .catch(() => {
        if (isMounted) setPostsError('Could not load posts.');
      })
      .finally(() => {
        if (isMounted) setPostsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [username]);

  // Append the next cursor page, deduplicating by `post.id` in case new posts shifted the feed
  async function loadMorePosts() {
    if (!username || !postsCursor || loadingMore) return;

    setLoadingMore(true);
    try {
      const page = await fetchUserPosts(username, {
        sort: 'new',
        cursor: postsCursor,
        limit: 25,
      });
      setPosts((previous) => {
        const seen = new Set(previous.map((post) => post.id));
        return [
          ...previous,
          ...page.items.filter((post) => !seen.has(post.id)),
        ];
      });
      setPostsCursor(page.nextCursor);
    } catch {
      setPostsError('Could not load more posts.');
    } finally {
      setLoadingMore(false);
    }
  }

  // Optimistically remove a deleted post and decrement the sidebar counter without a full refetch
  function handlePostDeleted(id: string) {
    setPosts((previous) => previous.filter((post) => post.id !== id));
    setSavedPosts((previous) => previous.filter((post) => post.id !== id));
    setProfile((previous) =>
      previous
        ? {
            ...previous,
            counts: {
              ...previous.counts,
              posts: Math.max(0, previous.counts.posts - 1),
            },
          }
        : previous
    );
  }

  // Load the first page of this user's comments sorted newest-first
  useEffect(() => {
    if (!username) return;

    let isMounted = true;
    setComments([]);
    setCommentsCursor(null);
    setCommentsError(null);
    setCommentsLoading(true);

    fetchUserComments(username, { limit: 25 })
      .then((page) => {
        if (!isMounted) return;
        setComments(page.items);
        setCommentsCursor(page.nextCursor);
      })
      .catch(() => {
        if (isMounted) setCommentsError('Could not load comments.');
      })
      .finally(() => {
        if (isMounted) setCommentsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [username]);

  async function loadMoreComments() {
    if (!username || !commentsCursor || loadingMoreComments) return;

    setLoadingMoreComments(true);
    try {
      const page = await fetchUserComments(username, {
        cursor: commentsCursor,
        limit: 25,
      });
      setComments((previous) => {
        const seen = new Set(previous.map((comment) => comment.id));
        return [
          ...previous,
          ...page.items.filter((comment) => !seen.has(comment.id)),
        ];
      });
      setCommentsCursor(page.nextCursor);
    } catch {
      setCommentsError('Could not load more comments.');
    } finally {
      setLoadingMoreComments(false);
    }
  }

  async function handleCommentDeleted(id: string) {
    if (!window.confirm('Delete this comment?')) return;
    try {
      await deleteComment(id);
      setComments((previous) => previous.filter((c) => c.id !== id));
      setProfile((previous) =>
        previous
          ? {
              ...previous,
              counts: {
                ...previous.counts,
                comments: Math.max(0, previous.counts.comments - 1),
              },
            }
          : previous
      );
    } catch {
      setCommentsError('Could not delete the comment.');
    }
  }

  if (loading) {
    return (
      <div className="page-container">
        <div className="card card-body">Loading u/{username}...</div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="page-container">
        <div className="card card-body" style={{ textAlign: 'center', padding: '48px 20px' }}>
          <h2 style={{ margin: '0 0 8px' }}>User not found</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '20px' }}>
            {error || `Sorry, nobody on Reddit Clone goes by u/${username}.`}
          </p>
          <Link to="/" className="btn btn-primary">
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  const cakeDay = new Date(profile.createdAt).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div className="page-container">
      <div className="profile-grid">
        {/* Left Main Column */}
        <div>
          <div className="card" style={{ marginBottom: '16px' }}>
            <div
              style={{
                display: 'flex',
                gap: '4px',
                padding: '10px 14px',
                borderBottom: '1px solid var(--border-color)',
              }}
            >
              {(
                (profile.isOwnProfile
                  ? ['overview', 'posts', 'comments', 'saved']
                  : ['overview', 'posts', 'comments']) as ProfileTab[]
              ).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className="btn"
                  style={{
                    background: activeTab === tab ? 'var(--bg-hover)' : 'transparent',
                    color:
                      activeTab === tab
                        ? 'var(--text-primary)'
                        : 'var(--text-secondary)',
                    textTransform: 'capitalize',
                    padding: '6px 14px',
                  }}
                >
                  {tab}
                </button>
              ))}
            </div>

            {activeTab === 'saved' ? (
              savedLoading && savedPosts.length === 0 ? (
                <div className="card-body">Loading saved posts...</div>
              ) : savedError && savedPosts.length === 0 ? (
                <div className="card-body">{savedError}</div>
              ) : savedPosts.length === 0 ? (
                <div className="card-body" style={{ textAlign: 'center', padding: '48px 24px' }}>
                  <Bookmark size={28} color="var(--text-secondary)" />
                  <p style={{ margin: '8px 0 6px', fontWeight: 600 }}>
                    No saved posts yet
                  </p>
                  <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                    Tap Save on any post to keep it here. Only you can see this tab.
                  </p>
                </div>
              ) : (
                <div>
                  <div className="post-list-card">
                    {savedPosts.map((post) => (
                      <PostCard
                        key={post.id}
                        post={post}
                        onDeleted={handlePostDeleted}
                      />
                    ))}
                  </div>
                  {savedCursor && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ margin: '12px 16px' }}
                      onClick={loadMoreSaved}
                      disabled={savedLoading}
                    >
                      {savedLoading ? 'Loading...' : 'Load more'}
                    </button>
                  )}
                  {savedError && (
                    <p style={{ margin: '0 16px 12px', fontSize: '0.8rem', color: 'var(--upvote)' }}>
                      {savedError}
                    </p>
                  )}
                </div>
              )
            ) : activeTab === 'comments' ? (
              commentsLoading && comments.length === 0 ? (
                <div className="card-body">Loading comments...</div>
              ) : commentsError && comments.length === 0 ? (
                <div className="card-body">{commentsError}</div>
              ) : comments.length === 0 ? (
                <div className="card-body" style={{ textAlign: 'center', padding: '48px 24px' }}>
                  <p style={{ margin: '0 0 6px', fontWeight: 600 }}>
                    u/{profile.username} hasn&apos;t commented yet
                  </p>
                  <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                    Comments will appear here once they reply to a post.
                  </p>
                </div>
              ) : (
                <div>
                  {comments.map((comment, idx) => {
                    const postUrl = `/r/${comment.post.community.name}/comments/${comment.post.id}/${comment.post.slug}`;
                    return (
                      <article
                        key={comment.id}
                        style={{
                          padding: '14px 18px',
                          borderTop: idx === 0 ? 'none' : '1px solid var(--border-color)',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: '6px',
                            fontSize: '0.8rem',
                            color: 'var(--text-secondary)',
                            marginBottom: '6px',
                          }}
                        >
                          <Link
                            to={`/r/${comment.post.community.name}`}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              fontWeight: 700,
                              color: 'var(--text-primary)',
                            }}
                          >
                            <CommunityIcon
                              name={comment.post.community.name}
                              iconUrl={comment.post.community.iconUrl}
                              size={18}
                            />
                            r/{comment.post.community.name}
                          </Link>
                          <span>·</span>
                          <Link to={postUrl} style={{ color: 'var(--reddit-blue)', fontWeight: 500 }}>
                            {comment.post.title}
                          </Link>
                          <span>·</span>
                          <span>{timeAgo(comment.createdAt)}</span>
                          {comment.editedAt && <span>(edited)</span>}
                        </div>

                        <p
                          style={{
                            margin: '0 0 8px',
                            fontSize: '0.92rem',
                            lineHeight: 1.5,
                            whiteSpace: 'pre-wrap',
                          }}
                        >
                          {comment.body}
                        </p>

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '14px',
                            fontSize: '0.78rem',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          <span>
                            <strong>{comment.score}</strong>{' '}
                            {comment.score === 1 ? 'point' : 'points'}
                          </span>
                          <Link to={postUrl} style={{ color: 'var(--reddit-blue)', fontWeight: 600 }}>
                            View discussion
                          </Link>
                          {profile.isOwnProfile && (
                            <button
                              type="button"
                              onClick={() => handleCommentDeleted(comment.id)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                background: 'none',
                                border: 'none',
                                color: 'var(--danger)',
                                fontSize: '0.78rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                                padding: 0,
                              }}
                            >
                              <Trash2 size={13} />
                              Delete
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}

                  {commentsCursor && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ margin: '12px 16px' }}
                      onClick={loadMoreComments}
                      disabled={loadingMoreComments}
                    >
                      {loadingMoreComments ? 'Loading...' : 'Load more'}
                    </button>
                  )}

                  {commentsError && comments.length > 0 && (
                    <p
                      style={{
                        margin: '0 16px 12px',
                        fontSize: '0.8rem',
                        color: 'var(--upvote)',
                      }}
                    >
                      {commentsError}
                    </p>
                  )}
                </div>
              )
            ) : postsLoading ? (
              <div className="card-body">Loading posts...</div>
            ) : postsError && posts.length === 0 ? (
              <div className="card-body">{postsError}</div>
            ) : posts.length === 0 ? (
              <div className="card-body" style={{ textAlign: 'center', padding: '48px 24px' }}>
                <p style={{ margin: '0 0 6px', fontWeight: 600 }}>
                  u/{profile.username} hasn&apos;t posted yet
                </p>
                <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                  Posts will appear here once they publish something.
                </p>
              </div>
            ) : (
              <div>
                <div className="post-list-card">
                  {(activeTab === 'overview' ? posts.slice(0, 3) : posts).map(
                    (post) => (
                      <PostCard
                        key={post.id}
                        post={post}
                        onDeleted={handlePostDeleted}
                      />
                    )
                  )}
                </div>

                {activeTab === 'overview' && posts.length > 3 && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ margin: '12px 16px' }}
                    onClick={() => setActiveTab('posts')}
                  >
                    View all posts
                  </button>
                )}

                {activeTab === 'overview' && comments.length > 0 && (
                  <div style={{ borderTop: '1px solid var(--border-color)', marginTop: '8px' }}>
                    <div
                      style={{
                        padding: '12px 18px 4px',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      Recent Comments
                    </div>
                    {comments.slice(0, 3).map((comment, idx) => {
                      const postUrl = `/r/${comment.post.community.name}/comments/${comment.post.id}/${comment.post.slug}`;
                      return (
                        <article
                          key={comment.id}
                          style={{
                            padding: '12px 18px',
                            borderTop: idx === 0 ? 'none' : '1px solid var(--border-color)',
                          }}
                        >
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                            <Link to={`/r/${comment.post.community.name}`} style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                              r/{comment.post.community.name}
                            </Link>
                            {' · '}
                            <Link to={postUrl} style={{ color: 'var(--reddit-blue)' }}>
                              {comment.post.title}
                            </Link>
                            {' · '}
                            <span>{timeAgo(comment.createdAt)}</span>
                          </div>
                          <p style={{ margin: 0, fontSize: '0.9rem', lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>
                            {comment.body}
                          </p>
                        </article>
                      );
                    })}
                    {comments.length > 3 && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ margin: '4px 16px 14px' }}
                        onClick={() => setActiveTab('comments')}
                      >
                        View all comments
                      </button>
                    )}
                  </div>
                )}

                {activeTab === 'posts' && postsCursor && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ margin: '12px 16px' }}
                    onClick={loadMorePosts}
                    disabled={loadingMore}
                  >
                    {loadingMore ? 'Loading...' : 'Load more'}
                  </button>
                )}

                {postsError && posts.length > 0 && (
                  <p
                    style={{
                      margin: '0 16px 12px',
                      fontSize: '0.8rem',
                      color: 'var(--upvote)',
                    }}
                  >
                    {postsError}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Reddit-Style Profile Sidebar */}
        <aside className="card">
          {/* Top Banner */}
          <div
            style={{
              height: '92px',
              background: 'linear-gradient(135deg, #0079d3 0%, #33a8ff 100%)',
            }}
          />

          <div className="card-body" style={{ paddingTop: 0 }}>
            <div
              style={{
                marginTop: '-42px',
                marginBottom: '12px',
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'space-between',
              }}
            >
              <div
                style={{
                  border: '4px solid var(--bg-surface)',
                  borderRadius: '50%',
                  display: 'inline-flex',
                  background: 'var(--bg-surface)',
                }}
              >
                <UserAvatar
                  username={profile.username}
                  avatarUrl={profile.avatarUrl}
                  size={76}
                />
              </div>

              {/* Show edit button only if the logged-in user owns this profile */}
              {!profile.isOwnProfile && (
                <button
                  type="button"
                  className="btn btn-outline-blue"
                  style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                  onClick={() =>
                    isAuthenticated
                      ? navigate(`/messages/${profile.username}`)
                      : openAuthModal('login')
                  }
                >
                  <MessageCircle size={14} />
                  Chat
                </button>
              )}

              {profile.isOwnProfile && (
                <Link
                  to="/settings"
                  className="btn btn-outline-blue"
                  style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                >
                  <Edit3 size={14} />
                  Edit Profile
                </Link>
              )}
            </div>

            <h1 style={{ margin: '0 0 2px', fontSize: '1.25rem' }}>
              {profile.displayName || profile.username}
            </h1>
            <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '12px' }}>
              u/{profile.username}
            </div>

            {profile.bio ? (
              <p style={{ margin: '0 0 16px', fontSize: '0.9rem', lineHeight: 1.45 }}>
                {profile.bio}
              </p>
            ) : (
              <p style={{ margin: '0 0 16px', fontSize: '0.85rem', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
                No bio yet.
              </p>
            )}

            {/* Stats Row */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr 1fr',
                gap: '12px',
                padding: '12px 0',
                borderTop: '1px solid var(--border-color)',
                borderBottom: '1px solid var(--border-color)',
                marginBottom: '14px',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 700, fontSize: '0.95rem' }}>
                  <FileText size={15} color="var(--reddit-blue)" />
                  {profile.counts.posts}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  Posts
                </div>
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 700, fontSize: '0.95rem' }}>
                  <MessageSquare size={15} color="var(--reddit-orange)" />
                  {profile.counts.comments}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  Comments
                </div>
              </div>
              <div title="Upvotes minus downvotes from other people on their posts and comments">
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 700, fontSize: '0.95rem' }}>
                  <ArrowBigUp size={15} color="var(--reddit-orange)" />
                  {profile.counts.karma}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  Karma
                </div>
              </div>
            </div>

            {/* Cake Day */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '16px' }}>
              <Calendar size={15} />
              <span>Cake day: <strong style={{ color: 'var(--text-primary)' }}>{cakeDay}</strong></span>
            </div>

            {/* Joined Communities */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-secondary)', marginBottom: '8px' }}>
                <Users size={14} />
                Joined Communities
              </div>
              {profile.joinedCommunities.length === 0 ? (
                <p style={{ margin: 0, fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
                  No communities joined yet.
                </p>
              ) : (
                <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                  {profile.joinedCommunities.map((c) => (
                    <li key={c.id}>
                      <Link to={`/r/${c.name}`} className="profile-community">
                        <CommunityIcon
                          name={c.name}
                          iconUrl={c.iconUrl}
                          size={20}
                        />
                        <span>r/{c.name}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
