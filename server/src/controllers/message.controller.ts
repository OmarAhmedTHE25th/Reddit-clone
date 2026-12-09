import { Request, Response, NextFunction } from 'express';
import {
  getThread,
  getUnreadCount,
  listConversations,
  sendMessage,
} from '../services/message.service.js';
import type {
  SendMessageInput,
  ThreadQuery,
} from '../validations/message.validation.js';

export async function listMyConversations(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const conversations = await listConversations(req.user!.id);
    res.status(200).json({ conversations });
  } catch (error) {
    next(error);
  }
}

export async function getMyUnreadCount(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    res.status(200).json(await getUnreadCount(req.user!.id));
  } catch (error) {
    next(error);
  }
}

export async function getThreadWithUser(
  req: Request<{ username: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = res.locals.validatedQuery as ThreadQuery;
    const thread = await getThread(req.user!.id, req.params.username, query);
    res.status(200).json(thread);
  } catch (error) {
    next(error);
  }
}

export async function sendMessageToUser(
  req: Request<{ username: string }, unknown, SendMessageInput>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await sendMessage(req.user!.id, req.params.username, req.body.body);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}
