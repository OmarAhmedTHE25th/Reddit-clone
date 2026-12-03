import jwt from 'jsonwebtoken';
export const AUTH_TOKEN_EXPIRES_IN = '7d';
function getJwtSecret() {
    const secret = process.env.JWT_SECRET ||
        process.env.JWT_ACCESS_SECRET;
    if (!secret) {
        throw new Error('JWT_SECRET is not set in environment variables');
    }
    return secret;
}
export function signAuthToken(payload) {
    return jwt.sign(payload, getJwtSecret(), {
        expiresIn: AUTH_TOKEN_EXPIRES_IN,
    });
}
export function verifyAuthToken(token) {
    return jwt.verify(token, getJwtSecret());
}
