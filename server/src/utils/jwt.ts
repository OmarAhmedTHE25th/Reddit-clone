import jwt from 'jsonwebtoken';

export interface AuthTokenPayload {
  sub: string;
  username: string;
}

export const AUTH_TOKEN_EXPIRES_IN = '7d';

function getJwtSecret(): string {
  const secret =
      process.env.JWT_SECRET ||
      process.env.JWT_ACCESS_SECRET;

  if (!secret) {
    throw new Error('JWT_SECRET is not set in environment variables');
  }

  return secret;
}

export function signAuthToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, getJwtSecret(), {
    expiresIn: AUTH_TOKEN_EXPIRES_IN,
  });
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  return jwt.verify(token, getJwtSecret()) as AuthTokenPayload;
}