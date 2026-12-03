import crypto from 'crypto';

// Hard security bounds for password-reset OTPs:
// - 5-minute window limits exposure if an email is intercepted
// - 3 attempts blocks brute-forcing a 6-digit (1,000,000 combinations) code
const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MAX_ATTEMPTS = 3;

interface OtpRecord {
  codeHash: string;     // SHA-256 hash of the 6-digit OTP (never keep plaintext codes in memory)
  expiresAt: number;    // Epoch ms when this code becomes invalid
  attemptsLeft: number; // Counts down from `MAX_ATTEMPTS`; record is purged at 0
  verified: boolean;    // Flipped to `true` by `verifyPasswordResetOtp` to unlock `/reset-password`
}

// NOTE: In-memory store keyed by normalized email.
// Deliberately kept out of `schema.prisma` so teammates don't hit migration conflicts.
// Trade-off: active OTPs are cleared if the Node process restarts (acceptable for a single-instance server).
const otpStore = new Map<string, OtpRecord>();

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase(); // Prevent case-sensitivity mismatches between step 1, 2, and 3
}

function hashCode(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex');
}

/*!
* @brief Generate and store a fresh 6-digit numeric OTP for `email`
* @return Plaintext 6-digit code to hand off to `sendPasswordResetOtpEmail`
*/
export function createPasswordResetOtp(email: string): string {
  const key = normalizeEmail(email);
  const code = String(crypto.randomInt(100000, 1000000)); // CSPRNG; always 6 digits [100000..999999]

  // Overwrites any previous pending OTP for this email and resets the 3-attempt counter
  otpStore.set(key, {
    codeHash: hashCode(code),
    expiresAt: Date.now() + OTP_TTL_MS,
    attemptsLeft: MAX_ATTEMPTS,
    verified: false,
  });

  return code;
}

export type VerifyOtpResult =
  | { ok: true }
  | { ok: false; reason: 'missing' | 'expired' | 'max_attempts' | 'invalid'; attemptsLeft?: number };

/*!
* @brief Validate a user-supplied OTP against the stored hash, expiry, and attempt budget
* @return Structured result telling the controller whether to unlock password reset or report remaining tries
*/
export function verifyPasswordResetOtp(email: string, code: string): VerifyOtpResult {
  const key = normalizeEmail(email);
  const record = otpStore.get(key);

  if (!record) {
    return { ok: false, reason: 'missing' };
  }

  if (Date.now() > record.expiresAt) {
    otpStore.delete(key); // Clean up stale entry immediately
    return { ok: false, reason: 'expired' };
  }

  if (record.codeHash === hashCode(code.trim())) {
    record.verified = true; // Unlock `resetPassword` for the remainder of the 5-minute window
    return { ok: true };
  }

  record.attemptsLeft -= 1;

  if (record.attemptsLeft <= 0) {
    otpStore.delete(key); // Burn the OTP once all 3 tries are spent; user must request a new one
    return { ok: false, reason: 'max_attempts', attemptsLeft: 0 };
  }

  return { ok: false, reason: 'invalid', attemptsLeft: record.attemptsLeft };
}

/*!
* @brief Gate checked by `POST /api/auth/reset-password` before allowing a password overwrite
* @return `true` only if an unexpired OTP for `email` has already passed `verifyPasswordResetOtp`
*/
export function isPasswordResetVerified(email: string): boolean {
  const key = normalizeEmail(email);
  const record = otpStore.get(key);

  if (!record) return false;
  if (Date.now() > record.expiresAt) {
    otpStore.delete(key);
    return false;
  }

  return record.verified;
}

// Always call after a successful password reset so the verified state cannot be replayed
export function clearPasswordResetOtp(email: string): void {
  otpStore.delete(normalizeEmail(email));
}
