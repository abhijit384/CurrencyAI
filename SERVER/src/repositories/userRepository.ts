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
  phone_number: string | null;
  date_of_birth: string | null;
}
export const userRepository = {
  async findByEmail(email: string) {
    return await database.get('SELECT * FROM users WHERE email = ?', email.toLowerCase()) as UserRow | undefined;
  },
  async findById(id: string) {
    return await database.get('SELECT * FROM users WHERE id = ?', id) as UserRow | undefined;
  },
  async findByPhoneNumber(phoneNumber: string) {
    return await database.get('SELECT * FROM users WHERE phone_number = ?', phoneNumber) as UserRow | undefined;
  },
  async create(
    name: string,
    email: string,
    passwordHash: string,
    verified = false,
    phoneNumber: string | null = null,
    dateOfBirth: string | null = null,
  ) {
    const row: UserRow = {
      id: randomUUID(),
      name,
      email: email.toLowerCase(),
      password_hash: passwordHash,
      created_at: new Date().toISOString(),
      email_verified_at: verified ? new Date().toISOString() : null,
      token_version: 0,
      phone_number: phoneNumber,
      date_of_birth: dateOfBirth,
    };
    await database.run(
      'INSERT INTO users (id,name,email,password_hash,created_at,email_verified_at,phone_number,date_of_birth) VALUES (?,?,?,?,?,?,?,?)', row.id, row.name, row.email, row.password_hash, row.created_at, row.email_verified_at, row.phone_number, row.date_of_birth);
    return row;
  },
  async markVerified(id: string) {
    const verifiedAt = new Date().toISOString();
    await database.run('UPDATE users SET email_verified_at = ? WHERE id = ?', verifiedAt, id);
    return verifiedAt;
  },
  async updateProfile(id: string, name: string, phoneNumber: string, dateOfBirth: string) {
    await database.run(
      'UPDATE users SET name = ?, phone_number = ?, date_of_birth = ? WHERE id = ?',
      name,
      phoneNumber,
      dateOfBirth,
      id,
    );
    return await this.findById(id);
  },
  async deleteById(id: string) {
    return await database.run('DELETE FROM users WHERE id = ?', id);
  },
  async completeMissingProfile(id: string, phoneNumber?: string, dateOfBirth?: string) {
    await database.run(
      'UPDATE users SET phone_number = COALESCE(phone_number, ?), date_of_birth = COALESCE(date_of_birth, ?) WHERE id = ?',
      phoneNumber ?? null,
      dateOfBirth ?? null,
      id,
    );
    return await this.findById(id);
  },
};
