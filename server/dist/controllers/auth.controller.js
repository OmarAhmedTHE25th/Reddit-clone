import prisma from '../config/db.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { signAuthToken } from '../utils/jwt.js';
import { createPasswordResetOtp, verifyPasswordResetOtp, isPasswordResetVerified, clearPasswordResetOtp, } from '../utils/otp.js';
import { sendPasswordResetOtpEmail } from '../utils/mailer.js';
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
/**
 * POST /api/auth/forgot-password
 * Generates a 6-digit OTP valid for 5 minutes and emails it if the account exists.
 */
export async function forgotPassword(req, res, next) {
    try {
        const { email } = req.body;
        const user = await prisma.user.findFirst({
            where: { email: { equals: email, mode: 'insensitive' } },
            select: { email: true },
        });
        if (user) {
            const otp = createPasswordResetOtp(user.email);
            await sendPasswordResetOtpEmail(user.email, otp);
        }
        res.status(200).json({
            message: 'If an account with that email exists, a 6-digit code has been sent.',
        });
    }
    catch (error) {
        next(error);
    }
}
/**
 * POST /api/auth/verify-otp
 * Verifies the 6-digit OTP within the 5-minute window and 3-attempt limit.
 */
export function verifyResetOtp(req, res) {
    const { email, otp } = req.body;
    const result = verifyPasswordResetOtp(email, otp);
    if (result.ok) {
        res.status(200).json({ message: 'OTP verified. You may now set a new password.' });
        return;
    }
    if (result.reason === 'max_attempts') {
        res.status(400).json({
            error: 'Too many failed attempts. Please request a new code.',
            attemptsLeft: 0,
        });
        return;
    }
    if (result.reason === 'invalid') {
        const left = result.attemptsLeft ?? 0;
        res.status(400).json({
            error: `Invalid code. ${left} ${left === 1 ? 'attempt' : 'attempts'} remaining.`,
            attemptsLeft: left,
        });
        return;
    }
    res.status(400).json({
        error: 'Code is invalid or has expired. Please request a new one.',
    });
}
/**
 * POST /api/auth/reset-password
 * Updates the user's password after OTP verification and clears the OTP.
 */
export async function resetPassword(req, res, next) {
    try {
        const { email, newPassword } = req.body;
        if (!isPasswordResetVerified(email)) {
            res.status(400).json({
                error: 'Please verify your OTP first or request a new code.',
            });
            return;
        }
        const user = await prisma.user.findFirst({
            where: { email: { equals: email, mode: 'insensitive' } },
            select: { id: true, email: true },
        });
        if (!user) {
            clearPasswordResetOtp(email);
            res.status(404).json({ error: 'Account not found' });
            return;
        }
        const passwordHash = await hashPassword(newPassword);
        await prisma.user.update({
            where: { id: user.id },
            data: { passwordHash },
        });
        clearPasswordResetOtp(user.email);
        res.status(200).json({
            message: 'Password updated successfully. You can now log in.',
        });
    }
    catch (error) {
        next(error);
    }
}
