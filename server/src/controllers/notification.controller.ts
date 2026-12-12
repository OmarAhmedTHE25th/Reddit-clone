import { Request, Response, NextFunction } from 'express';
import {
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notification.service.js';
import type { NotificationsQuery } from '../validations/notification.validation.js';

export async function listMyNotifications(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = res.locals.validatedQuery as NotificationsQuery;
    res.status(200).json(await listNotifications(req.user!.id, query));
  } catch (error) {
    next(error);
  }
}

export async function getMyUnreadNotificationCount(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    res.status(200).json(await getUnreadNotificationCount(req.user!.id));
  } catch (error) {
    next(error);
  }
}

export async function readNotification(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await markNotificationRead(req.user!.id, req.params.id);
    res.status(204).end();
  } catch (error) {
    next(error);
  }
}

export async function readAllNotifications(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    res.status(200).json(await markAllNotificationsRead(req.user!.id));
  } catch (error) {
    next(error);
  }
}
