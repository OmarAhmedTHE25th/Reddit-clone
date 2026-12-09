import { z } from 'zod';

export const COMMENT_SORTS = ['best', 'top', 'new', 'old'] as const;

const commentBody = z
  .string()
  .trim()
  .min(1, 'Comment cannot be empty')
  .max(10000, 'Comment must be at most 10,000 characters');

export const createCommentSchema = z.object({
  body: commentBody,
  parentId: z.string().uuid('parentId must be a comment id').optional().nullable(),
});

export const updateCommentSchema = z.object({
  body: commentBody,
});

export const listCommentsQuerySchema = z.object({
  sort: z.enum(COMMENT_SORTS).default('best'),
});

export type CommentSort = (typeof COMMENT_SORTS)[number];
export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type UpdateCommentInput = z.infer<typeof updateCommentSchema>;
export type ListCommentsQuery = z.infer<typeof listCommentsQuerySchema>;
