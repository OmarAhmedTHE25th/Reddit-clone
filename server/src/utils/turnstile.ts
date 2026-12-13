// Server-side verification for Cloudflare Turnstile tokens.
// See: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

interface SiteVerifyResponse {
  success: boolean;
  'error-codes'?: string[];
}

/*!
* @brief Verify a single-use Cloudflare Turnstile token submitted by `AuthModal`
*
* NOTE: When `TURNSTILE_SECRET_KEY` is unset (local dev without Cloudflare keys),
* verification is skipped with a console warning so teammates aren't blocked.
* In production, always set `TURNSTILE_SECRET_KEY` in `server/.env` (or your host's env vars).
*/
export async function verifyTurnstileToken(
  token: string | undefined,
  remoteIp?: string
): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;

  if (!secret) {
    console.warn(
      '[turnstile] TURNSTILE_SECRET_KEY not set — skipping bot verification.'
    );
    return true;
  }

  if (!token) {
    return false;
  }

  const body = new URLSearchParams({
    secret,
    response: token,
  });
  if (remoteIp) {
    body.set('remoteip', remoteIp);
  }

  const response = await fetch(SITEVERIFY_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!response.ok) {
    return false;
  }

  const data = (await response.json()) as SiteVerifyResponse;
  return Boolean(data.success);
}
