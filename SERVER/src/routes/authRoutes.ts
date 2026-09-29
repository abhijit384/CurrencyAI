import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { userRepository } from '../repositories/userRepository.js';
import { authService } from '../services/authService.js';
import { loginSchema, signupSchema } from '../validators/auth.js';
export const authRoutes = Router();
authRoutes.post('/signup', async (req, res, next) => { try { const body = signupSchema.parse(req.body); res.status(201).json(await authService.signup(body.name, body.email, body.password)); } catch (e) { next(e); } });
authRoutes.post('/login', async (req, res, next) => { try { const body = loginSchema.parse(req.body); res.json(await authService.login(body.email, body.password)); } catch (e) { next(e); } });
authRoutes.get('/me', requireAuth, (req, res) => { const user = userRepository.findById(req.userId!); if (!user) return res.status(404).json({ code: 'USER_NOT_FOUND', message: 'Account not found.' }); return res.json({ user: authService.publicUser(user) }); });
