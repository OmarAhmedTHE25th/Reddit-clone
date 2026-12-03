import jwt from 'jsonwebtoken';

// Minimal claims embedded in every signed JWT.
// Keep this payload small (only `sub` + `username`):
// - It is sent on every authenticated HTTP request in the `Authorization` header
// - Mutable profile fields (bio, avatarUrl, displayName) are loaded fresh from Postgres in `requireAuth`
export interface AuthTokenPayload {
  sub: string;      // Standard JWT "subject" claim -> `User.id` (UUID)
  username: string; // Convenience claim for logging/debugging without a DB lookup
}

// Single-token session lifetime; matches how long `localStorage.authToken` remains valid on the client
export const AUTH_TOKEN_EXPIRES_IN = '7d';

// NOTE: Supports both `JWT_SECRET` and the legacy `JWT_ACCESS_SECRET` name so teammates'
// existing `.env` files keep working without requiring everyone to rename variables.
function getJwtSecret(): string {
  const secret =
      process.env.JWT_SECRET ||
      process.env.JWT_ACCESS_SECRET;

  if (!secret) {
    throw new Error('JWT_SECRET is not set in environment variables'); // Fail fast rather than signing with an empty key
  }

  return secret;
}

/*!
* @brief Sign a new HS256 JWT for an authenticated user
* @param payload Minimal identity claims (`sub`, `username`)
* @return Compact JWT string valid for `AUTH_TOKEN_EXPIRES_IN`
*/
export function signAuthToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, getJwtSecret(), {
    expiresIn: AUTH_TOKEN_EXPIRES_IN,
  });
}

/*!
* @brief Verify JWT signature and expiration, throwing on tampered or expired tokens
* @param token Raw token extracted from `Authorization: Bearer <token>`
* @return Decoded `AuthTokenPayload`
*/
export function verifyAuthToken(token: string): AuthTokenPayload {
  return jwt.verify(token, getJwtSecret()) as AuthTokenPayload;
}
