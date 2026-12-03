import jwt from 'jsonwebtoken';
// Single-token session lifetime; matches how long `localStorage.authToken` remains valid on the client
export const AUTH_TOKEN_EXPIRES_IN = '7d';
// NOTE: Supports both `JWT_SECRET` and the legacy `JWT_ACCESS_SECRET` name so teammates'
// existing `.env` files keep working without requiring everyone to rename variables.
function getJwtSecret() {
    const secret = process.env.JWT_SECRET ||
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
export function signAuthToken(payload) {
    return jwt.sign(payload, getJwtSecret(), {
        expiresIn: AUTH_TOKEN_EXPIRES_IN,
    });
}
/*!
* @brief Verify JWT signature and expiration, throwing on tampered or expired tokens
* @param token Raw token extracted from `Authorization: Bearer <token>`
* @return Decoded `AuthTokenPayload`
*/
export function verifyAuthToken(token) {
    return jwt.verify(token, getJwtSecret());
}
