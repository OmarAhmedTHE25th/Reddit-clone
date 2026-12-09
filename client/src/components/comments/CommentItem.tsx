import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Pencil, ShieldX, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAuthAction } from '../../hooks/useAuthAction';
import { useVote, type VoteApi } from '../../hooks/useVote';
import { voteComment, type CommentDto } from '../../api/comments';
import { formatFullDate, formatScore, timeAgo } from '../../utils/format';
import UserAvatar from '../common/UserAvatar';
import VotePill from '../feed/VotePill';
import CommentComposer from './CommentComposer';
import { countDescendants } from './tree';

/** Past this depth, threads fold behind a "Continue this thread" button. */
export const MAX_VISIBLE_DEPTH = 8;

const commentVoteApi: VoteApi = { submit: voteComment };

export interface CommentActions {
  canReply: boolean;
  viewerIsModerator: boolean;
  postAuthorId: string;
  reply: (parentId: string | null, body: string) => Promise<void>;
  edit: (id: string, body: string) => Promise<void>;
  remove: (id: string, mode: 'delete' | 'remove') => Promise<void>;
  vote: (id: string, score: number, myVote: number) => void;
}

interface Props {
  comment: CommentDto;
  actions: CommentActions;
}

export default function CommentItem({ comment, actions }: Props) {
  const { user } = useAuth();
  const runIfAuthenticated = useAuthAction();
  const { score, myVote, vote, error: voteError } = useVote(
    comment,
    (nextScore, nextVote) => actions.vote(comment.id, nextScore, nextVote),
    commentVoteApi
  );
  const [collapsed, setCollapsed] = useState(false);
  const [replying, setReplying] = useState(false);
  const [editing, setEditing] = useState(false);
  const [continued, setContinued] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const active = comment.status === 'ACTIVE';
  const isAuthor = Boolean(user && comment.author?.id === user.id);
  const isOp = comment.author?.id === actions.postAuthorId;
  const hiddenByDepth =
    comment.depth >= MAX_VISIBLE_DEPTH && comment.replies.length > 0 && !continued;

  async function handleDelete(mode: 'delete' | 'remove') {
    const prompt =
      mode === 'delete'
        ? 'Delete this comment?'
        : 'Remove this comment as a moderator?';
    if (!window.confirm(prompt)) return;
    setActionError(null);
    try {
      await actions.remove(comment.id, mode);
    } catch {
      setActionError(
        mode === 'delete'
          ? 'Could not delete the comment.'
          : 'Could not remove the comment.'
      );
    }
  }

  const authorName = comment.author ? `u/${comment.author.username}` : '[deleted]';

  return (
    <div className={`comment${collapsed ? ' collapsed' : ''}`} id={`c-${comment.id}`}>
      <div className="comment-gutter">
        {comment.author ? (
          <UserAvatar
            username={comment.author.username}
            avatarUrl={comment.author.avatarUrl}
            size={24}
          />
        ) : (
          <div className="avatar comment-avatar-deleted" style={{ width: 24, height: 24 }} />
        )}
        {!collapsed && (
          <button
            type="button"
            className="comment-thread-line"
            aria-label="Collapse thread"
            onClick={() => setCollapsed(true)}
          />
        )}
      </div>

      <div className="comment-main">
        <div className="comment-meta">
          {comment.author ? (
            <Link to={`/u/${comment.author.username}`} className="comment-author">
              {authorName}
            </Link>
          ) : (
            <span className="comment-author muted-author">{authorName}</span>
          )}
          {isOp && active && <span className="comment-op">OP</span>}
          <span className="post-dot">•</span>
          <time dateTime={comment.createdAt} title={formatFullDate(comment.createdAt)}>
            {timeAgo(comment.createdAt)}
          </time>
          {comment.editedAt && active && (
            <span className="comment-edited" title={formatFullDate(comment.editedAt)}>
              • edited
            </span>
          )}
          {collapsed && (
            <button
              type="button"
              className="comment-expand"
              onClick={() => setCollapsed(false)}
            >
              {formatScore(score)} points
              {comment.replies.length > 0 &&
                ` • ${countDescendants(comment)} more ${
                  countDescendants(comment) === 1 ? 'reply' : 'replies'
                }`}{' '}
              [+]
            </button>
          )}
        </div>

        {!collapsed && (
          <>
            {editing ? (
              <CommentComposer
                initialValue={comment.body ?? ''}
                submitLabel="Save"
                autoFocus
                onSubmit={async (body) => {
                  await actions.edit(comment.id, body);
                  setEditing(false);
                }}
                onCancel={() => setEditing(false)}
              />
            ) : (
              <p className={`comment-body${active ? '' : ' muted'}`}>
                {active
                  ? comment.body
                  : comment.status === 'DELETED'
                    ? '[deleted]'
                    : '[removed by moderator]'}
              </p>
            )}

            {active && !editing && (
              <div className="comment-actions">
                <VotePill score={score} value={myVote} onVote={vote} small />
                {actions.canReply && (
                  <button
                    type="button"
                    className="comment-action"
                    onClick={() => runIfAuthenticated(() => setReplying(true))}
                  >
                    <MessageSquare size={16} /> Reply
                  </button>
                )}
                {isAuthor && (
                  <>
                    <button
                      type="button"
                      className="comment-action"
                      onClick={() => setEditing(true)}
                    >
                      <Pencil size={16} /> Edit
                    </button>
                    <button
                      type="button"
                      className="comment-action"
                      onClick={() => void handleDelete('delete')}
                    >
                      <Trash2 size={16} /> Delete
                    </button>
                  </>
                )}
                {actions.viewerIsModerator && !isAuthor && (
                  <button
                    type="button"
                    className="comment-action"
                    onClick={() => void handleDelete('remove')}
                  >
                    <ShieldX size={16} /> Remove
                  </button>
                )}
              </div>
            )}

            {(voteError || actionError) && (
              <p className="comment-error">{voteError ?? actionError}</p>
            )}

            {replying && (
              <div className="comment-reply-box">
                <CommentComposer
                  placeholder={`Reply to ${authorName}`}
                  submitLabel="Reply"
                  autoFocus
                  onSubmit={async (body) => {
                    await actions.reply(comment.id, body);
                    setReplying(false);
                  }}
                  onCancel={() => setReplying(false)}
                />
              </div>
            )}

            {comment.replies.length > 0 &&
              (hiddenByDepth ? (
                <button
                  type="button"
                  className="comment-continue"
                  onClick={() => setContinued(true)}
                >
                  Continue this thread ({countDescendants(comment)} more)
                </button>
              ) : (
                <div className="comment-replies">
                  {comment.replies.map((reply) => (
                    <CommentItem key={reply.id} comment={reply} actions={actions} />
                  ))}
                </div>
              ))}
          </>
        )}
      </div>
    </div>
  );
}
