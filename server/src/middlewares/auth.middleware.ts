import { Request, Response, NextFunction } from 'express';
import prisma from '../config/db.js';
import { verifyAuthToken } from '../utils/jwt.js';

export interface AuthenticatedUser {
  id: string;
  username: string;
  email: string;
  displayName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  createdAt: Date;
}

// Augment Express Request globally so teammates get typed `req.user` automatically
declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.slice(7).trim();
  return token.length > 0 ? token : null;
}

async function findUserFromToken(token: string): Promise<AuthenticatedUser | null> {
  const payload = verifyAuthToken(token);

  return prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      username: true,
      email: true,
      displayName: true,
      bio: true,
      avatarUrl: true,
      createdAt: true,
    },
  });
}

/**
 * Strictly requires a valid Bearer JWT token.
 * Used to protect private routes.
 */
export async function requireAuth(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req);

    if (!token) {
      // No token provided, block the request
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const user = await findUserFromToken(token);

    if (!user) {
      // Token is valid but user no longer exists in DB
      res.status(401).json({ error: 'User account no longer exists' });
      return;
    }

    // Attach authenticated user to the request object
    req.user = user;
    next();
  } catch {
    // Token verification failed (expired or malformed)
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

/**
 * Optionally authenticates public requests.
 * Allows access even without a token, but populates req.user if a valid token is present.
 */
export async function optionalAuth(
    req: Request,
    _res: Response,
    next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req);

    if (!token) {
      // No token, but it's okay for optional routes
      next();
      return;
    }

    const user = await findUserFromToken(token);

    if (user) {
      // Valid token found, identify the user
      req.user = user;
    }
  } catch {
    // Ignore invalid token on optional public routes.
  }

  next();
}