import { database } from '../config/database.js';

export type OtpPurpose = 'signup' | 'login' | 'password_reset' | 'account_deletion';
export const otpTableFor = (purpose: OtpPurpose) =>
  purpose === 'password_reset'
    ? 'password_reset_challenges'
    : purpose === 'account_deletion'
      ? 'account_deletion_challenges'
      : 'otp_challenges';
const tableFor = otpTableFor;
const tableById = async (id: string) => tableFor((await otpRepository.find(id))?.purpose ?? 'signup');
export interface OtpChallengeRow {
  id: string;
  purpose: OtpPurpose;
  email: string;
  user_id: string | null;
  pending_name: string | null;
  pending_password_hash: string | null;
  pending_phone_number?: string | null;
  pending_date_of_birth?: string | null;
  otp_hash: string;
  expires_at: number;
  resend_available_at: number;
  attempts_remaining: number;
  resend_count: number;
  consumed_at: number | null;
  created_at: number;
}

export const otpRepository = {
  async create(row: OtpChallengeRow) {
    await database.run(
      `INSERT INTO ${tableFor(row.purpose)} (id,purpose,email,user_id,pending_name,pending_password_hash,pending_phone_number,pending_date_of_birth,otp_hash,expires_at,resend_available_at,attempts_remaining,resend_count,consumed_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      row.id,
      row.purpose,
      row.email,
      row.user_id,
      row.pending_name,
      row.pending_password_hash,
      row.pending_phone_number ?? null,
      row.pending_date_of_birth ?? null,
      row.otp_hash,
      row.expires_at,
      row.resend_available_at,
      row.attempts_remaining,
      row.resend_count,
      row.consumed_at,
      row.created_at,
    );
    return row;
  },
  async find(id: string) {
    return (await database.get('SELECT * FROM otp_challenges WHERE id = ?', id) ??
      await database.get('SELECT * FROM account_deletion_challenges WHERE id = ?', id) ??
      await database.get('SELECT * FROM password_reset_challenges WHERE id = ?', id)) as unknown as
      OtpChallengeRow | undefined;
  },
  async invalidate(email: string, purpose: OtpPurpose, now: number) {
    await database.run(
      `UPDATE ${tableFor(purpose)} SET consumed_at = ? WHERE email = ? AND purpose = ? AND consumed_at IS NULL`, now, email, purpose);
  },
  async consume(id: string, now: number) {
    await database.run(
      `UPDATE ${await tableById(id)} SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL`, now, id);
  },
  async decrementAttempts(id: string) {
    await database.run(
      `UPDATE ${await tableById(id)} SET attempts_remaining = MAX(0, attempts_remaining - 1) WHERE id = ?`, id);
  },
  async rotate(id: string, otpHash: string, expiresAt: number, resendAvailableAt: number) {
    await database.run(
      `UPDATE ${await tableById(id)} SET otp_hash = ?, expires_at = ?, resend_available_at = ?, attempts_remaining = 5, resend_count = resend_count + 1 WHERE id = ? AND consumed_at IS NULL`, otpHash, expiresAt, resendAvailableAt, id);
  },
  async remove(id: string) {
    await database.run(`DELETE FROM ${await tableById(id)} WHERE id = ?`, id);
  },
};
