import prisma from '../config/db.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { signAuthToken } from '../utils/jwt.js';
const PUBLIC_USER_SELECT = {
    id: true,
    username: true,
    email: true,
    displayName: true,
    bio: true,
    avatarUrl: true,
    createdAt: true,
    updatedAt: true,
};
/**
 * POST /api/auth/register
 */
export async function register(req, res, next) {
    try {
        const { username, email, password, displayName } = req.body;
        const existingUser = await prisma.user.findFirst({
            where: {
                OR: [
                    { username: { equals: username, mode: 'insensitive' } },
                    { email: { equals: email, mode: 'insensitive' } },
                ],
            },
            select: { username: true, email: true },
        });
        if (existingUser) {
            const isEmailConflict = existingUser.email.toLowerCase() === email.toLowerCase();
            res.status(409).json({
                error: isEmailConflict
                    ? 'Email is already registered'
                    : 'Username is already taken',
                field: isEmailConflict ? 'email' : 'username',
            });
            return;
        }
        const passwordHash = await hashPassword(password);
        const user = await prisma.user.create({
            data: {
                username,
                email,
                passwordHash,
                displayName: displayName || username,
            },
            select: PUBLIC_USER_SELECT,
        });
        const token = signAuthToken({
            sub: user.id,
            username: user.username,
        });
        res.status(201).json({
            token,
            user,
        });
    }
    catch (error) {
        next(error);
    }
}
/**
 * POST /api/auth/login
 */
export async function login(req, res, next) {
    try {
        const { identifier, password } = req.body;
        const user = await prisma.user.findFirst({
            where: {
                OR: [
                    { email: { equals: identifier, mode: 'insensitive' } },
                    { username: { equals: identifier, mode: 'insensitive' } },
                ],
            },
        });
        if (!user) {
            res.status(401).json({ error: 'Invalid credentials' });
            return;
        }
        const isPasswordValid = await verifyPassword(password, user.passwordHash);
        if (!isPasswordValid) {
            res.status(401).json({ error: 'Invalid credentials' });
            return;
        }
        const token = signAuthToken({
            sub: user.id,
            username: user.username,
        });
        res.status(200).json({
            token,
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                displayName: user.displayName,
                bio: user.bio,
                avatarUrl: user.avatarUrl,
                createdAt: user.createdAt,
                updatedAt: user.updatedAt,
            },
        });
    }
    catch (error) {
        next(error);
    }
}
/**
 * GET /api/auth/me
 */
export function getMe(req, res) {
    res.status(200).json({ user: req.user });
}
