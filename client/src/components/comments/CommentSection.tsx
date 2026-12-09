import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  createComment,
  deleteComment,
  fetchComments,
  removeComment,
  updateComment,
  type CommentDto,
  type CommentSort,
} from '../../api/comments';
import type { PostDto } from '../../api/posts';
import { formatScore } from '../../utils/format';
import UserAvatar from '../common/UserAvatar';
import CommentComposer from './CommentComposer';
import CommentItem, { type CommentActions } from './CommentItem';
import { countActive, insertReply, mapComment, prune } from './tree';

const SORT_LABELS: Record<CommentSort, string> = {
  best: 'Best',
  top: 'Top',
  new: 'New',
  old: 'Old',
};

interface Props {
  post: PostDto;
  onCountChange: (count: number) => void;
}

export default function CommentSection({ post, onCountChange }: Props) {
  const { user, isAuthenticated, openAuthModal } = useAuth();
  const [sort, setSort] = useState<CommentSort>('best');
  const [comments, setComments] = useState<CommentDto[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const postId = post.id;
  const viewerId = user?.id ?? null;

  useEffect(() => {
    let active = true;
    setLoadError(null);
    fetchComments(postId, sort)
      .then((next) => {
        if (active) setComments(next);
      })
      .catch(() => {
        if (active) setLoadError('Could not load comments.');
      });
    return () => {
      active = false;
    };
    // Refetch when the viewer changes so myVote and edit rights are correct.
  }, [postId, sort, viewerId, reloadKey]);

  // Keep the post's comment counter in sync with what is on screen.
  useEffect(() => {
    if (comments) onCountChange(countActive(comments));
  }, [comments, onCountChange]);

  const applyTree = useCallback(
    (update: (current: CommentDto[]) => CommentDto[]) => {
      setComments((current) => (current ? update(current) : current));
    },
    []
  );

  const canReply = post.status === 'ACTIVE';

  const actions: CommentActions = useMemo(
    () => ({
      canReply,
      viewerIsModerator: Boolean(post.viewerIsModerator),
      postAuthorId: post.author.id,
      async reply(parentId, body) {
        const created = await createComment(postId, { body, parentId });
        applyTree((current) => insertReply(current, created));
      },
      async edit(id, body) {
        const updated = await updateComment(id, body);
        applyTree((current) =>
          mapComment(current, id, (comment) => ({
            ...comment,
            body: updated.body,
            editedAt: updated.editedAt,
          }))
        );
      },
      async remove(id, mode) {
        if (mode === 'delete') await deleteComment(id);
        else await removeComment(id);
        applyTree((current) =>
          prune(
            mapComment(current, id, (comment) => ({
              ...comment,
              status: mode === 'delete' ? 'DELETED' : 'REMOVED',
              body: null,
              author: mode === 'delete' ? null : comment.author,
            }))
          )
        );
      },
      vote(id, score, myVote) {
        // Store the result so collapsing/re-rendering keeps the new score.
        setComments((current) =>
          current
            ? mapComment(current, id, (comment) => ({ ...comment, score, myVote }))
            : current
        );
      },
    }),
    [applyTree, canReply, post.author.id, post.viewerIsModerator, postId]
  );

  return (
    <section id="comments" className="comments-card" aria-label="Comments">
      <div className="comments-header">
        <h2 className="comments-title">
          {formatScore(post.commentCount)}{' '}
          {post.commentCount === 1 ? 'comment' : 'comments'}
        </h2>
        <label className="comments-sort">
          Sort by:
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as CommentSort)}
          >
            {(Object.keys(SORT_LABELS) as CommentSort[]).map((key) => (
              <option key={key} value={key}>
                {SORT_LABELS[key]}
              </option>
            ))}
          </select>
        </label>
      </div>

      {!canReply ? (
        <p className="muted comments-locked">
          Comments are locked because this post is no longer available.
        </p>
      ) : isAuthenticated ? (
        <div className="comment-composer-row">
          <UserAvatar
            username={user?.username ?? 'you'}
            avatarUrl={user?.avatarUrl ?? null}
            size={32}
          />
          <div className="comment-composer-slot">
            <CommentComposer
              collapsible
              placeholder="Join the conversation"
              onSubmit={(body) => actions.reply(null, body)}
            />
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="comment-composer-collapsed"
          onClick={() => openAuthModal('login')}
        >
          Log in to join the conversation
        </button>
      )}

      {loadError ? (
        <div className="comments-empty">
          <p className="muted">{loadError}</p>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setReloadKey((key) => key + 1)}
          >
            Try again
          </button>
        </div>
      ) : comments === null ? (
        <p className="muted comments-empty">Loading comments...</p>
      ) : comments.length === 0 ? (
        <div className="comments-empty">
          <p className="comments-empty-title">No comments yet</p>
          <p className="muted">Be the first to share what you think.</p>
        </div>
      ) : (
        <div className="comment-list">
          {comments.map((comment) => (
            <CommentItem key={comment.id} comment={comment} actions={actions} />
          ))}
        </div>
      )}
    </section>
  );
}
