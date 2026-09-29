import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { userRepository, type UserRow } from '../repositories/userRepository.js';
const publicUser = (user: UserRow) => ({ id: user.id, name: user.name, email: user.email });
const token = (user: UserRow) => jwt.sign({ sub: user.id, type: 'access' }, env.AUTH_SECRET, { expiresIn: '7d', issuer: 'currencyai-api' });
export const authService = {
  async signup(name: string, email: string, password: string) { if (userRepository.findByEmail(email)) throw Object.assign(new Error('An account already exists for this email.'), { status: 409, code: 'EMAIL_IN_USE' }); const user = userRepository.create(name, email, await bcrypt.hash(password, 12)); return { user: publicUser(user), token: token(user) }; },
  async login(email: string, password: string) { const user = userRepository.findByEmail(email); if (!user || !(await bcrypt.compare(password, user.password_hash))) throw Object.assign(new Error('Email or password is incorrect.'), { status: 401, code: 'INVALID_CREDENTIALS' }); return { user: publicUser(user), token: token(user) }; },
  verify(value: string) { const payload = jwt.verify(value, env.AUTH_SECRET, { issuer: 'currencyai-api' }); if (typeof payload !== 'object' || typeof payload.sub !== 'string') throw new Error('INVALID_TOKEN'); return payload.sub; },
  publicUser,
};
