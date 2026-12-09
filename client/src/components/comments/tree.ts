import type { CommentDto } from '../../api/comments';

/** Total number of visible (ACTIVE) comments in a subtree list. */
export function countActive(comments: CommentDto[]): number {
  return comments.reduce(
    (total, comment) =>
      total + (comment.status === 'ACTIVE' ? 1 : 0) + countActive(comment.replies),
    0
  );
}

export function countDescendants(comment: CommentDto): number {
  return comment.replies.reduce(
    (total, reply) => total + 1 + countDescendants(reply),
    0
  );
}

/** Returns a new tree with `fn` applied to the comment with `id`. */
export function mapComment(
  comments: CommentDto[],
  id: string,
  fn: (comment: CommentDto) => CommentDto
): CommentDto[] {
  return comments.map((comment) => {
    if (comment.id === id) return fn(comment);
    if (comment.replies.length === 0) return comment;
    const replies = mapComment(comment.replies, id, fn);
    return replies === comment.replies ? comment : { ...comment, replies };
  });
}

/** New replies go to the top of their thread so the author sees them. */
export function insertReply(
  comments: CommentDto[],
  reply: CommentDto
): CommentDto[] {
  if (!reply.parentId) return [reply, ...comments];
  return mapComment(comments, reply.parentId, (parent) => ({
    ...parent,
    replies: [reply, ...parent.replies],
  }));
}

/**
 * Mirrors the server: a deleted/removed comment stays as a placeholder
 * only while it still has replies. Dead leaves (and ancestors that become
 * dead leaves) disappear.
 */
export function prune(comments: CommentDto[]): CommentDto[] {
  const result: CommentDto[] = [];
  for (const comment of comments) {
    const replies = prune(comment.replies);
    if (comment.status !== 'ACTIVE' && replies.length === 0) continue;
    result.push(replies === comment.replies ? comment : { ...comment, replies });
  }
  return result;
}
