import { z } from 'zod';

// Keep usernames URL-safe so `/u/:username` never needs awkward percent-encoding
const USERNAME_REGEX = /^[a-zA-Z0-9_-]+$/;

// Schema for `POST /api/auth/register`.
// NOTE: Password max length is capped at 72 characters because bcrypt silently truncates
// inputs beyond 72 bytes — rejecting longer passwords avoids giving a false sense of entropy.
export const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(20, 'Username must be at most 20 characters')
    .regex(
      USERNAME_REGEX,
      'Username can only contain letters, numbers, underscores, and hyphens'
    ),
  email: z
    .string()
    .trim()
    .toLowerCase() // Normalize before uniqueness checks and DB insertion
    .email('Please provide a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password must be at most 72 characters')
    .regex(/[A-Za-z]/, 'Password must contain at least one letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  displayName: z
    .string()
    .trim()
    .min(1, 'Display name cannot be empty')
    .max(50, 'Display name must be at most 50 characters')
    .optional(),
  // Required in production when `TURNSTILE_SECRET_KEY` is configured on the server
  turnstileToken: z.string().trim().min(1).optional(),
});

// Schema for `POST /api/auth/login`.
// `identifier` accepts either email or username so users don't have to remember which one they used.
export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, 'Email or username is required'),
  password: z.string().min(1, 'Password is required'), // Don't enforce complexity rules on login
});

// Schema for `PATCH /api/users/me`.
// All fields are optional so clients can send partial updates, but at least one field must be present.
export const updateProfileSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .max(50, 'Display name must be at most 50 characters')
      .nullable()
      .optional(),
    bio: z
      .string()
      .trim()
      .max(300, 'Bio must be at most 300 characters')
      .nullable()
      .optional(),
    avatarUrl: z
      .string()
      .trim()
      .url('Avatar URL must be a valid URL')
      .max(500, 'Avatar URL is too long')
      .or(z.literal('')) // Allow empty string so users can clear their custom avatar back to default
      .nullable()
      .optional(),
  })
  .refine(
    (data) =>
      data.displayName !== undefined ||
      data.bio !== undefined ||
      data.avatarUrl !== undefined,
    { message: 'Provide at least one field to update (displayName, bio, or avatarUrl)' }
  );

// Schema for `GET /api/users/search?q=...&page=1&limit=10`.
// Uses `z.coerce.number()` because Express query params always arrive as strings.
export const searchUsersQuerySchema = z.object({
  q: z.string().trim().min(1, 'Search query "q" is required').max(50),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10), // Cap page size at 50 to prevent heavy queries
});

// Step 1 of forgot-password: request an OTP for an email address
export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address'),
});

// Step 2 of forgot-password: verify the 6-digit numeric OTP
export const verifyOtpSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address'),
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
});

// Step 3 of forgot-password: set a new password using the same strength rules as `registerSchema`
export const resetPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address'),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password must be at most 72 characters')
    .regex(/[A-Za-z]/, 'Password must contain at least one letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
});

// Schema for `GET /api/users/:username/comments?cursor=...&limit=25`
export const userCommentsQuerySchema = z.object({
  cursor: z.string().trim().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(25),
});

// Inferred TypeScript input types consumed by `auth.controller.ts` and `user.controller.ts`
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type SearchUsersQuery = z.infer<typeof searchUsersQuerySchema>;
export type UserCommentsQuery = z.infer<typeof userCommentsQuerySchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
