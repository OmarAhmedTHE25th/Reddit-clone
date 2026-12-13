import { Request, Response, NextFunction } from 'express';
import prisma from '../config/db.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { signAuthToken } from '../utils/jwt.js';
import {
  createPasswordResetOtp,
  verifyPasswordResetOtp,
  isPasswordResetVerified,
  clearPasswordResetOtp,
} from '../utils/otp.js';
import { sendPasswordResetOtpEmail } from '../utils/mailer.js';
import { verifyTurnstileToken } from '../utils/turnstile.js';
import type {
  RegisterInput,
  LoginInput,
  ForgotPasswordInput,
  VerifyOtpInput,
  ResetPasswordInput,
} from '../validations/auth.validation.js';

// Whitelist of `User` columns safe to return to the client.
// Never select `passwordHash` when returning user objects from auth endpoints.
const PUBLIC_USER_SELECT = {
  id: true,
  username: true,
  email: true,
  displayName: true,
  bio: true,
  avatarUrl: true,
  createdAt: true,
  updatedAt: true,
} as const;

/*!
* @brief `POST /api/auth/register` — Create a new user account and issue an initial JWT
*
* Input is pre-validated by `validateBody(registerSchema)`.
* Checks case-insensitive uniqueness on both `username` and `email` before inserting,
* hashes the password with bcrypt (12 rounds), and returns `201 Created` with `{ token, user }`.
*/
export async function register(
    req: Request<unknown, unknown, RegisterInput>,
    res: Response,
    next: NextFunction
): Promise<void> {
  try {
    const { username, email, password, displayName, turnstileToken } = req.body;

    // Verify Cloudflare Turnstile challenge before touching the database
    const isHuman = await verifyTurnstileToken(turnstileToken, req.ip);
    if (!isHuman) {
      res.status(400).json({
        error: 'Bot verification failed. Please complete the challenge and try again.',
      });
      return;
    }

    // Case-insensitive lookup so "Alice" and "alice" cannot register two separate accounts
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
      const isEmailConflict =
          existingUser.email.toLowerCase() === email.toLowerCase();

      // Return `field` alongside `error` so `AuthModal` can highlight the exact input box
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
        displayName: displayName || username, // Default display name to username when omitted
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
  } catch (error) {
    next(error); // Forward unexpected DB errors to the global Express error handler
  }
}

/*!
* @brief `POST /api/auth/login` — Authenticate using email or username + password
*
* Input is pre-validated by `validateBody(loginSchema)`.
* NOTE: Both "user not found" and "wrong password" return the exact same generic
* `401 Invalid credentials` response to prevent attackers from enumerating valid accounts.
*/
export async function login(
    req: Request<unknown, unknown, LoginInput>,
    res: Response,
    next: NextFunction
): Promise<void> {
  try {
    const { identifier, password } = req.body;

    // Allow users to sign in with either their email address or their handle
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

    // Manually pick public fields since `user` above included `passwordHash` for verification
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
  } catch (error) {
    next(error);
  }
}

/*!
* @brief `GET /api/auth/me` — Return the currently authenticated user
*
* Protected by `requireAuth`, which already verified the JWT and hydrated `req.user`.
*/
export function getMe(req: Request, res: Response): void {
  res.status(200).json({ user: req.user });
}

/*!
* @brief `POST /api/auth/forgot-password` — Step 1: issue a 5-minute 6-digit OTP
*
* Always responds with `200 OK` and a generic message whether or not the email exists,
* so this endpoint cannot be abused to probe registered email addresses.
*/
export async function forgotPassword(
  req: Request<unknown, unknown, ForgotPasswordInput>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { email } = req.body;

    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { email: true },
    });

    if (user) {
      const otp = createPasswordResetOtp(user.email); // Stored hashed in memory (5m TTL, 3 tries)
      await sendPasswordResetOtpEmail(user.email, otp); // Emails via SMTP or logs to console in dev
    }

    res.status(200).json({
      message: 'If an account with that email exists, a 6-digit code has been sent.',
    });
  } catch (error) {
    next(error);
  }
}

/*!
* @brief `POST /api/auth/verify-otp` — Step 2: check the 6-digit OTP within 3 attempts
*
* On success, marks the OTP record as verified so `resetPassword` will accept the new password.
* On failure, reports `attemptsLeft` so the UI knows when to force requesting a fresh code.
*/
export function verifyResetOtp(
  req: Request<unknown, unknown, VerifyOtpInput>,
  res: Response
): void {
  const { email, otp } = req.body;
  const result = verifyPasswordResetOtp(email, otp);

  if (result.ok) {
    res.status(200).json({ message: 'OTP verified. You may now set a new password.' });
    return;
  }

  if (result.reason === 'max_attempts') {
    res.status(400).json({
      error: 'Too many failed attempts. Please request a new code.',
      attemptsLeft: 0, // Signals `AuthModal` to bounce the user back to Step 1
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

  // Covers both `'missing'` and `'expired'` with one clear message
  res.status(400).json({
    error: 'Code is invalid or has expired. Please request a new one.',
  });
}

/*!
* @brief `POST /api/auth/reset-password` — Step 3: overwrite password after OTP verification
*
* Refuses the request unless `verifyResetOtp` succeeded within the 5-minute OTP window.
* Clears the OTP record immediately after updating `User.passwordHash` so it cannot be reused.
*/
export async function resetPassword(
  req: Request<unknown, unknown, ResetPasswordInput>,
  res: Response,
  next: NextFunction
): Promise<void> {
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
      clearPasswordResetOtp(email); // Defensive cleanup in case account was deleted mid-flow
      res.status(404).json({ error: 'Account not found' });
      return;
    }

    const passwordHash = await hashPassword(newPassword);

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    clearPasswordResetOtp(user.email); // One-time use: burn the verified OTP right away

    res.status(200).json({
      message: 'Password updated successfully. You can now log in.',
    });
  } catch (error) {
    next(error);
  }
}
