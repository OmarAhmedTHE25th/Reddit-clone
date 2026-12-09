import { Request, Response, NextFunction } from 'express';
import {
  applyCommentVote,
  createComment,
  deleteComment,
  listCommentTree,
  removeComment,
  updateComment,
} from '../services/comment.service.js';
import type {
  CreateCommentInput,
  ListCommentsQuery,
  UpdateCommentInput,
} from '../validations/comment.validation.js';

export async function listPostComments(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { sort } = res.locals.validatedQuery as ListCommentsQuery;
    const comments = await listCommentTree(
      req.params.id,
      req.user?.id ?? null,
      sort
    );
    res.status(200).json({ comments, sort });
  } catch (error) {
    next(error);
  }
}

export async function createPostComment(
  req: Request<{ id: string }, unknown, CreateCommentInput>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const comment = await createComment(req.params.id, req.user!.id, req.body);
    res.status(201).json({ comment });
  } catch (error) {
    next(error);
  }
}

export async function editComment(
  req: Request<{ id: string }, unknown, UpdateCommentInput>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const comment = await updateComment(req.params.id, req.user!.id, req.body);
    res.status(200).json({ comment });
  } catch (error) {
    next(error);
  }
}

export async function deleteCommentById(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await deleteComment(req.params.id, req.user!.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

export async function removeCommentById(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await removeComment(req.params.id, req.user!.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

export async function voteOnComment(
  req: Request<{ id: string }, unknown, { value: -1 | 0 | 1 }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await applyCommentVote(
      req.user!.id,
      req.params.id,
      req.body.value
    );
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}
