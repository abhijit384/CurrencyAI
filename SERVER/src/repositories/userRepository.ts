import { randomUUID } from 'node:crypto';
import { db } from '../config/database.js';
export interface UserRow { id: string; name: string; email: string; password_hash: string; created_at: string; }
export const userRepository = {
  findByEmail(email: string) { return db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase()) as unknown as UserRow | undefined; },
  findById(id: string) { return db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as UserRow | undefined; },
  create(name: string, email: string, passwordHash: string) { const row: UserRow = { id: randomUUID(), name, email: email.toLowerCase(), password_hash: passwordHash, created_at: new Date().toISOString() }; db.prepare('INSERT INTO users (id,name,email,password_hash,created_at) VALUES (?,?,?,?,?)').run(row.id, row.name, row.email, row.password_hash, row.created_at); return row; },
};
