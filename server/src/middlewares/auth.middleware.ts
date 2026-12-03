import { Request, Response, NextFunction } from 'express';
import prisma from '../config/db.js';
import { verifyAuthToken } from '../utils/jwt.js';

// Shape attached to `req.user` after token verification.
// Explicitly omits `passwordHash` so downstream controllers can safely serialize `req.user`.
export interface AuthenticatedUser {
  id: string;
  username: string;
  email: string;
  displayName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  createdAt: Date;
}

// Augment Express's global `Request` interface so all route handlers across the team
// get typed `req.user` automatically without casting `req as any`.
declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

// Pull the raw JWT out of `Authorization: Bearer <token>`, returning `null` if absent or malformed
function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.slice(7).trim(); // Strip the 7-char `"Bearer "` prefix
  return token.length > 0 ? token : null;
}

// Verify the JWT and hydrate the user from Postgres.
// Doing a DB lookup here guarantees deleted accounts are rejected immediately even before token expiry.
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

/*!
* @brief Hard auth gate for protected routes (creating posts, voting, editing profile, etc.)
*
* Verifies `Authorization: Bearer <token>`, attaches `req.user`, and short-circuits
* with `401 Unauthorized` if the token is missing, invalid, expired, or orphaned.
*/
export async function requireAuth(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req);

    if (!token) {
      res.status(401).json({ error: 'Authentication required' }); // Caller didn't send a Bearer header
      return;
    }

    const user = await findUserFromToken(token);

    if (!user) {
      res.status(401).json({ error: 'User account no longer exists' }); // Valid JWT, but row was deleted
      return;
    }

    req.user = user; // Downstream handlers can safely use `req.user!`
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' }); // Signature mismatch or past `exp`
  }
}

/*!
* @brief Soft auth middleware for public routes that personalize responses when logged in
*
* Never rejects a request:
* - Valid Bearer token -> populates `req.user` (e.g. for `isOwnProfile`, `myVote`, `viewerJoined`)
* - Missing/expired/invalid token -> leaves `req.user` undefined and continues normally
*/
export async function optionalAuth(
    req: Request,
    _res: Response,
    next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req);

    if (!token) {
      next(); // Anonymous visitor; nothing to hydrate
      return;
    }

    const user = await findUserFromToken(token);

    if (user) {
      req.user = user;
    }
  } catch {
    // Deliberately swallow JWT errors so stale tokens in `localStorage` don't break public pages
  }

  next();
}
