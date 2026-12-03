import crypto from 'crypto';

const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MAX_ATTEMPTS = 3;

interface OtpRecord {
  codeHash: string;
  expiresAt: number;
  attemptsLeft: number;
  verified: boolean;
}

const otpStore = new Map<string, OtpRecord>();

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function hashCode(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex');
}

/**
 * Generates a 6-digit numeric OTP valid for 5 minutes with 3 verification attempts.
 */
export function createPasswordResetOtp(email: string): string {
  const key = normalizeEmail(email);
  const code = String(crypto.randomInt(100000, 1000000));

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

export function verifyPasswordResetOtp(email: string, code: string): VerifyOtpResult {
  const key = normalizeEmail(email);
  const record = otpStore.get(key);

  if (!record) {
    return { ok: false, reason: 'missing' };
  }

  if (Date.now() > record.expiresAt) {
    otpStore.delete(key);
    return { ok: false, reason: 'expired' };
  }

  if (record.codeHash === hashCode(code.trim())) {
    record.verified = true;
    return { ok: true };
  }

  record.attemptsLeft -= 1;

  if (record.attemptsLeft <= 0) {
    otpStore.delete(key);
    return { ok: false, reason: 'max_attempts', attemptsLeft: 0 };
  }

  return { ok: false, reason: 'invalid', attemptsLeft: record.attemptsLeft };
}

/**
 * Checks whether an OTP for this email has been verified and has not expired.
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

export function clearPasswordResetOtp(email: string): void {
  otpStore.delete(normalizeEmail(email));
}
