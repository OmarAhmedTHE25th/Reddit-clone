import prisma from '../config/db.js';
import { verifyAuthToken } from '../utils/jwt.js';
function extractBearerToken(req) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return null;
    }
    const token = authHeader.slice(7).trim();
    return token.length > 0 ? token : null;
}
async function findUserFromToken(token) {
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
 */
export async function requireAuth(req, res, next) {
    try {
        const token = extractBearerToken(req);
        if (!token) {
            res.status(401).json({ error: 'Authentication required' });
            return;
        }
        const user = await findUserFromToken(token);
        if (!user) {
            res.status(401).json({ error: 'User account no longer exists' });
            return;
        }
        req.user = user;
        next();
    }
    catch {
        res.status(401).json({ error: 'Invalid or expired token' });
    }
}
/**
 * Optionally authenticates public requests.
 */
export async function optionalAuth(req, _res, next) {
    try {
        const token = extractBearerToken(req);
        if (!token) {
            next();
            return;
        }
        const user = await findUserFromToken(token);
        if (user) {
            req.user = user;
        }
    }
    catch {
        // Ignore invalid token on optional public routes.
    }
    next();
}
