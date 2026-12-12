import { Prisma } from '@prisma/client';
import prisma from '../config/db.js';
import { HttpError } from '../utils/httpError.js';
import type {
  CommentSort,
  CreateCommentInput,
  UpdateCommentInput,
} from '../validations/comment.validation.js';
import { notifyReply } from './notification.service.js';
import type { VoteResult } from './post.service.js';

const commentInclude = {
  author: {
    select: { id: true, username: true, displayName: true, avatarUrl: true },
  },
} satisfies Prisma.CommentInclude;

type CommentWithAuthor = Prisma.CommentGetPayload<{
  include: typeof commentInclude;
}>;

export interface CommentDto {
  id: string;
  postId: string;
  parentId: string | null;
  /** null when the comment was deleted or removed. */
  body: string | null;
  status: string;
  createdAt: Date;
  editedAt: Date | null;
  score: number;
  myVote: number;
  /** null when the author deleted the comment. */
  author: CommentWithAuthor['author'] | null;
  depth: number;
  replies: CommentDto[];
}

function toCommentDto(
  comment: CommentWithAuthor,
  myVote: number,
  depth: number
): CommentDto {
  const active = comment.status === 'ACTIVE';
  return {
    id: comment.id,
    postId: comment.postId,
    parentId: comment.parentId,
    body: active ? comment.body : null,
    status: comment.status,
    createdAt: comment.createdAt,
    editedAt: comment.editedAt,
    score: comment.score,
    myVote: active ? myVote : 0,
    author: comment.status === 'DELETED' ? null : comment.author,
    depth,
    replies: [],
  };
}

/**
 * Lower bound of the Wilson score interval (95%) for the upvote ratio.
 * This is the "best" (confidence) sort Reddit uses for comments: a 10/1
 * comment beats a 1/0 comment, even though both are "100% liked".
 */
function wilsonLowerBound(ups: number, downs: number): number {
  const n = ups + downs;
  if (n === 0) return 0;
  const z = 1.959964;
  const p = ups / n;
  return (
    (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) /
    (1 + (z * z) / n)
  );
}

function comparator(
  sort: CommentSort
): (a: CommentWithAuthor, b: CommentWithAuthor) => number {
  const byNew = (a: CommentWithAuthor, b: CommentWithAuthor) =>
    b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id);

  switch (sort) {
    case 'new':
      return byNew;
    case 'old':
      return (a, b) => -byNew(a, b);
    case 'top':
      return (a, b) => b.score - a.score || byNew(a, b);
    case 'best':
    default:
      return (a, b) =>
        wilsonLowerBound(b.ups, b.downs) - wilsonLowerBound(a.ups, a.downs) ||
        b.score - a.score ||
        byNew(a, b);
  }
}

async function isCommunityModerator(
  userId: string,
  communityId: string
): Promise<boolean> {
  const community = await prisma.community.findUnique({
    where: { id: communityId },
    select: {
      creatorId: true,
      members: { where: { userId }, select: { role: true } },
    },
  });
  if (!community) return false;
  return (
    community.creatorId === userId || community.members[0]?.role === 'MODERATOR'
  );
}

/**
 * Returns the whole comment tree for a post, siblings sorted by `sort`.
 *
 * The post's comments are loaded in one query and assembled in memory.
 * Deleted/removed comments keep their place (as "[deleted]"/"[removed]")
 * only while they still have visible replies; dead leaves are pruned.
 */
export async function listCommentTree(
  postId: string,
  viewerId: string | null,
  sort: CommentSort
): Promise<CommentDto[]> {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { id: true },
  });
  if (!post) throw new HttpError(404, 'Post not found');

  const comments = await prisma.comment.findMany({
    where: { postId },
    include: commentInclude,
  });
  if (comments.length === 0) return [];

  const votes = viewerId
    ? await prisma.commentVote.findMany({
        where: { userId: viewerId, comment: { postId } },
        select: { commentId: true, value: true },
      })
    : [];
  const voteMap = new Map(votes.map((vote) => [vote.commentId, vote.value]));

  const childrenOf = new Map<string | null, CommentWithAuthor[]>();
  for (const comment of comments) {
    const key = comment.parentId;
    const siblings = childrenOf.get(key);
    if (siblings) siblings.push(comment);
    else childrenOf.set(key, [comment]);
  }

  const compare = comparator(sort);

  function build(parentId: string | null, depth: number): CommentDto[] {
    const siblings = childrenOf.get(parentId);
    if (!siblings) return [];
    siblings.sort(compare);

    const result: CommentDto[] = [];
    for (const comment of siblings) {
      const replies = build(comment.id, depth + 1);
      if (comment.status !== 'ACTIVE' && replies.length === 0) continue;
      const dto = toCommentDto(comment, voteMap.get(comment.id) ?? 0, depth);
      dto.replies = replies;
      result.push(dto);
    }
    return result;
  }

  return build(null, 0);
}

async function getCommentDto(
  commentId: string,
  viewerId: string | null
): Promise<CommentDto> {
  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    include: commentInclude,
  });
  if (!comment) throw new HttpError(404, 'Comment not found');

  const vote = viewerId
    ? await prisma.commentVote.findUnique({
        where: { userId_commentId: { userId: viewerId, commentId } },
        select: { value: true },
      })
    : null;

  // Depth = number of ancestors. Walk up with one recursive query.
  const rows = await prisma.$queryRaw<Array<{ depth: number }>>`
    WITH RECURSIVE chain AS (
      SELECT id, "parentId", 0 AS depth FROM "Comment" WHERE id = ${commentId}
      UNION ALL
      SELECT c.id, c."parentId", chain.depth + 1
      FROM "Comment" c JOIN chain ON c.id = chain."parentId"
    )
    SELECT MAX(depth)::int AS depth FROM chain
  `;

  return toCommentDto(comment, vote?.value ?? 0, rows[0]?.depth ?? 0);
}

export async function createComment(
  postId: string,
  authorId: string,
  input: CreateCommentInput
): Promise<CommentDto> {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { status: true, authorId: true },
  });
  if (!post) throw new HttpError(404, 'Post not found');
  if (post.status !== 'ACTIVE') {
    throw new HttpError(409, 'You cannot comment on this post');
  }

  // Who gets notified: the post's author, or the parent comment's author for a reply
  let repliedToId = post.authorId;
  if (input.parentId) {
    const parent = await prisma.comment.findUnique({
      where: { id: input.parentId },
      select: { postId: true, status: true, authorId: true },
    });
    if (!parent || parent.postId !== postId) {
      throw new HttpError(404, 'Parent comment not found');
    }
    if (parent.status !== 'ACTIVE') {
      throw new HttpError(409, 'You cannot reply to this comment');
    }
    repliedToId = parent.authorId;
  }

  const created = await prisma.$transaction(async (tx) => {
    // Like posts, your own comment starts with your upvote, stored as a real
    // vote row so score === SUM(votes.value) holds.
    const comment = await tx.comment.create({
      data: {
        postId,
        authorId,
        parentId: input.parentId ?? null,
        body: input.body,
        ups: 1,
        downs: 0,
        score: 1,
      },
    });
    await tx.commentVote.create({
      data: { userId: authorId, commentId: comment.id, value: 1 },
    });
    await tx.post.update({
      where: { id: postId },
      data: { commentCount: { increment: 1 } },
    });
    return comment;
  });

  await notifyReply({
    userId: repliedToId,
    actorId: authorId,
    type: input.parentId ? 'COMMENT_REPLY' : 'POST_REPLY',
    postId,
    commentId: created.id,
  });

  return getCommentDto(created.id, authorId);
}

export async function updateComment(
  commentId: string,
  userId: string,
  input: UpdateCommentInput
): Promise<CommentDto> {
  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    select: { authorId: true, status: true, body: true },
  });
  if (!comment) throw new HttpError(404, 'Comment not found');
  if (comment.authorId !== userId) {
    throw new HttpError(403, 'You can only edit your own comments');
  }
  if (comment.status !== 'ACTIVE') {
    throw new HttpError(409, 'This comment can no longer be edited');
  }

  if (input.body !== comment.body) {
    await prisma.comment.update({
      where: { id: commentId },
      data: { body: input.body, editedAt: new Date() },
    });
  }
  return getCommentDto(commentId, userId);
}

/**
 * Moves an ACTIVE comment to `status` and decrements the post's
 * commentCount once. The conditional updateMany makes a double delete
 * (or delete racing a mod removal) a no-op instead of a double decrement.
 */
async function retireComment(
  commentId: string,
  postId: string,
  status: 'DELETED' | 'REMOVED'
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.comment.updateMany({
      where: { id: commentId, status: 'ACTIVE' },
      data: { status },
    });
    if (count === 1) {
      await tx.post.update({
        where: { id: postId },
        data: { commentCount: { decrement: 1 } },
      });
    }
  });
}

export async function deleteComment(
  commentId: string,
  userId: string
): Promise<void> {
  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    select: { authorId: true, postId: true },
  });
  if (!comment) throw new HttpError(404, 'Comment not found');
  if (comment.authorId !== userId) {
    throw new HttpError(403, 'You can only delete your own comments');
  }
  await retireComment(commentId, comment.postId, 'DELETED');
}

export async function removeComment(
  commentId: string,
  userId: string
): Promise<void> {
  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    select: { postId: true, post: { select: { communityId: true } } },
  });
  if (!comment) throw new HttpError(404, 'Comment not found');

  if (!(await isCommunityModerator(userId, comment.post.communityId))) {
    throw new HttpError(403, 'Only community moderators can remove comments');
  }
  await retireComment(commentId, comment.postId, 'REMOVED');
}

/**
 * Same shape as applyPostVote: lock the comment row, read the old vote,
 * upsert the new one, then apply relative deltas so concurrent votes
 * never lose updates.
 */
export async function applyCommentVote(
  userId: string,
  commentId: string,
  newValue: -1 | 0 | 1
): Promise<VoteResult> {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      Array<{ id: string; status: string; ups: number; downs: number; score: number }>
    >`
      SELECT id, status, ups, downs, score
      FROM "Comment"
      WHERE id = ${commentId}
      FOR UPDATE
    `;

    const comment = rows[0];
    if (!comment) throw new HttpError(404, 'Comment not found');
    if (comment.status !== 'ACTIVE') {
      throw new HttpError(409, 'You cannot vote on this comment');
    }

    const existing = await tx.$queryRaw<Array<{ value: number }>>`
      SELECT value
      FROM "CommentVote"
      WHERE "userId" = ${userId} AND "commentId" = ${commentId}
      FOR UPDATE
    `;
    const oldValue = existing[0]?.value ?? 0;

    if (oldValue === newValue) {
      return {
        ups: comment.ups,
        downs: comment.downs,
        score: comment.score,
        myVote: newValue,
      };
    }

    await tx.$executeRaw`
      INSERT INTO "CommentVote" ("userId", "commentId", "value")
      VALUES (${userId}, ${commentId}, ${newValue})
      ON CONFLICT ("userId", "commentId") DO UPDATE SET value = EXCLUDED.value
    `;

    const dUp = (newValue === 1 ? 1 : 0) - (oldValue === 1 ? 1 : 0);
    const dDown = (newValue === -1 ? 1 : 0) - (oldValue === -1 ? 1 : 0);
    const dScore = newValue - oldValue;

    const updated = await tx.$queryRaw<
      Array<{ ups: number; downs: number; score: number }>
    >`
      UPDATE "Comment"
      SET ups = ups + ${dUp},
          downs = downs + ${dDown},
          score = score + ${dScore}
      WHERE id = ${commentId}
      RETURNING ups, downs, score
    `;

    return { ...updated[0], myVote: newValue };
  });
}
