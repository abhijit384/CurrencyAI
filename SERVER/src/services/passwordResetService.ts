import { createHash, randomBytes } from 'node:crypto';
import { database, isPostgres } from '../config/database.js';
import { otpRepository } from '../repositories/otpRepository.js';
import { userRepository } from '../repositories/userRepository.js';
import { otpService } from './otpService.js';
import { hashPassword } from './passwordHash.js';

const message = 'If an account exists for this email, a reset code has been sent.';
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const invalid = () =>
  Object.assign(
    new Error('Reset verification has expired or is no longer valid. Request a new code.'),
    { status: 410, code: 'RESET_EXPIRED' },
  );
interface Grant {
  token_hash: string;
  user_id: string;
  token_version: number;
  expires_at: number;
  consumed_at: number | null;
}
const findGrant = async (value: string, lock = false) =>
  await database.get(`SELECT * FROM password_reset_grants WHERE token_hash = ?${isPostgres && lock ? ' FOR UPDATE' : ''}`, digest(value)) as unknown as Grant | undefined;
const checkGrant = async (grant: Grant | undefined) => {
  if (
    !grant ||
    grant.consumed_at !== null ||
    grant.expires_at <= Date.now() ||
    (await userRepository.findById(grant.user_id))?.token_version !== grant.token_version
  )
    throw invalid();
  return grant;
};
const requesting = new Set<string>();

export const passwordResetService = {
  async request(email: string) {
    const now = Date.now();
    const stats = await database.get(
        'SELECT COUNT(*) AS count, MAX(created_at) AS latest FROM password_reset_challenges WHERE email = ? AND created_at > ?', email, now - 3600000) as unknown as { count: number; latest: number | null };
    if (
      requesting.has(email) ||
      stats.count >= 5 ||
      (stats.latest !== null && now - stats.latest < 60000)
    )
      throw Object.assign(new Error('Please wait before requesting another reset code.'), {
        status: 429,
        code: 'RESET_SEND_LIMIT',
      });
    requesting.add(email);
    try {
      const user = await userRepository.findByEmail(email);
      // An unverified OAuth contact must not authorize recovery of a provider identity.
      // Existing email/password accounts keep their established recovery behavior.
      const unverifiedOAuth = user && !user.email_verified_at
        ? await database.get('SELECT id FROM auth_identities WHERE user_id = ?', user.id) : undefined;
      // Unknown addresses get an indistinguishable challenge, but no unsolicited email.
      const challenge = await otpService.create({
        purpose: 'password_reset',
        email,
        userId: unverifiedOAuth ? undefined : user?.id,
      });
      return { ...challenge, message };
    } finally {
      // Equalize the usual fast SMTP/unknown-account paths. Slow SMTP is an operational
      // timing side channel; account existence is never exposed in response bodies.
      const remaining = 1500 - (Date.now() - now);
      if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));
      requesting.delete(email);
    }
  },
  async verify(challengeId: string, code: string) {
    const challenge = await otpService.verify(challengeId, 'password_reset', code);
    const user = challenge.user_id ? await userRepository.findById(challenge.user_id) : undefined;
    if (!user) throw invalid();
    const resetToken = randomBytes(32).toString('base64url');
    await database.run(
      'INSERT INTO password_reset_grants (token_hash,user_id,token_version,expires_at) VALUES (?,?,?,?)', digest(resetToken), user.id, user.token_version, Date.now() + 300000);
    return { resetToken, expiresInSeconds: 300 };
  },
  async reset(resetToken: string, password: string) {
    await checkGrant(await findGrant(resetToken));
    const passwordHash = await hashPassword(password);
    // Recheck after async hashing; all mutations and one-use consumption are atomic.
    return database.transaction(async () => {
      const candidate = await findGrant(resetToken);
      if (!candidate) throw invalid();
      // All grants for this user share the same lock order: user, then grant.
      const user = await database.get<import('../repositories/userRepository.js').UserRow>(`SELECT * FROM users WHERE id = ?${isPostgres ? ' FOR UPDATE' : ''}`, candidate.user_id);
      if (!user) throw invalid();
      const grant = await checkGrant(await findGrant(resetToken, true));
      if (user.token_version !== grant.token_version) throw invalid();
      const now = Date.now();
      await database.run(
        'UPDATE password_reset_grants SET consumed_at = ? WHERE user_id = ? AND consumed_at IS NULL', now, user.id);
      await database.run(
        'UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?', passwordHash, user.id);
      await otpRepository.invalidate(user.email, 'password_reset', now);
      await otpRepository.invalidate(user.email, 'login', now);
      return { message: 'Your password has been updated. Log in with your new password.' };
    });
  },
};
