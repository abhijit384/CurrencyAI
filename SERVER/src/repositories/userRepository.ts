import { randomUUID } from 'node:crypto';
import { database } from '../config/database.js';
export interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  created_at: string;
  email_verified_at: string | null;
  token_version: number;
}
export const userRepository = {
  async findByEmail(email: string) {
    return await database.get('SELECT * FROM users WHERE email = ?', email.toLowerCase()) as UserRow | undefined;
  },
  async findById(id: string) {
    return await database.get('SELECT * FROM users WHERE id = ?', id) as UserRow | undefined;
  },
  async create(name: string, email: string, passwordHash: string, verified = false) {
    const row: UserRow = {
      id: randomUUID(),
      name,
      email: email.toLowerCase(),
      password_hash: passwordHash,
      created_at: new Date().toISOString(),
      email_verified_at: verified ? new Date().toISOString() : null,
      token_version: 0,
    };
    await database.run(
      'INSERT INTO users (id,name,email,password_hash,created_at,email_verified_at) VALUES (?,?,?,?,?,?)', row.id, row.name, row.email, row.password_hash, row.created_at, row.email_verified_at);
    return row;
  },
  async markVerified(id: string) {
    const verifiedAt = new Date().toISOString();
    await database.run('UPDATE users SET email_verified_at = ? WHERE id = ?', verifiedAt, id);
    return verifiedAt;
  },
};
