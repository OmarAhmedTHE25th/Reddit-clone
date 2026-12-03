import bcrypt from 'bcrypt';

// Cost factor for bcrypt hashing.
// 12 rounds sits in the sweet spot:
// - Slow enough (~250ms per hash) to make offline brute-force attacks impractical
// - Fast enough that login/registration still feels snappy under normal traffic
const SALT_ROUNDS = 12;

/*!
* @brief Hash a plaintext password with a freshly generated per-user salt
* @param plainPassword Raw password string validated by `registerSchema` / `resetPasswordSchema`
* @return Salted bcrypt hash safe to persist in `User.passwordHash`
*/
export async function hashPassword(plainPassword: string): Promise<string> {
  return bcrypt.hash(plainPassword, SALT_ROUNDS);
}

/*!
* @brief Constant-time comparison between a login attempt and a stored bcrypt hash
* @param plainPassword Raw password supplied by the caller
* @param passwordHash Stored bcrypt hash from `User.passwordHash`
* @return `true` if the password matches, `false` otherwise
*/
export async function verifyPassword(
  plainPassword: string,
  passwordHash: string
): Promise<boolean> {
  return bcrypt.compare(plainPassword, passwordHash); // Uses constant-time compare internally to avoid timing leaks
}
