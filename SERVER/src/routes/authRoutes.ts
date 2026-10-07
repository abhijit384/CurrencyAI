import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { userRepository } from '../repositories/userRepository.js';
import { authService } from '../services/authService.js';
import {
  loginSchema,
  resendOtpSchema,
  signupSchema,
  verifyOtpSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from '../validators/auth.js';
import { passwordResetService } from '../services/passwordResetService.js';
import { authRateLimit } from '../middleware/authRateLimit.js';
export const authRoutes = Router();
authRoutes.use(authRateLimit(120));
authRoutes.post(['/signup', '/login', '/otp/resend', '/password/forgot'], authRateLimit(60));

authRoutes.post('/password/forgot', async (req, res, next) => {
  try {
    const body = forgotPasswordSchema.parse(req.body);
    res.status(202).json(await passwordResetService.request(body.email));
  } catch (error) {
    next(error);
  }
});
authRoutes.post('/password/verify-otp', async (req, res, next) => {
  try {
    const body = verifyOtpSchema.parse(req.body);
    res.json(await passwordResetService.verify(body.challengeId, body.code));
  } catch (error) {
    next(error);
  }
});
authRoutes.post('/password/reset', async (req, res, next) => {
  try {
    const body = resetPasswordSchema.parse(req.body);
    res.json(await passwordResetService.reset(body.resetToken, body.password));
  } catch (error) {
    next(error);
  }
});
authRoutes.post('/signup', async (req, res, next) => {
  try {
    const body = signupSchema.parse(req.body);
    res.status(202).json(
      await authService.signup(
        body.name,
        body.email,
        body.password,
        body.phoneNumber,
        body.dateOfBirth,
      ),
    );
  } catch (e) {
    next(e);
  }
});
authRoutes.post('/signup/verify-otp', async (req, res, next) => {
  try {
    const body = verifyOtpSchema.parse(req.body);
    res.status(201).json(await authService.verifySignup(body.challengeId, body.code));
  } catch (e) {
    next(e);
  }
});
authRoutes.post('/login', async (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body);
    res.status(202).json(
      await authService.login(body.email, body.password, body.phoneNumber, body.dateOfBirth),
    );
  } catch (e) {
    next(e);
  }
});
authRoutes.post('/profile', requireAuth, async (req, res, next) => {
  try {
    const body = updateProfileSchema.parse(req.body);
    res.json(await authService.updateProfile(req.userId!, body.name, body.phoneNumber, body.dateOfBirth));
  } catch (error) {
    next(error);
  }
});
authRoutes.post('/login/verify-otp', async (req, res, next) => {
  try {
    const body = verifyOtpSchema.parse(req.body);
    res.json(await authService.verifyLogin(body.challengeId, body.code));
  } catch (e) {
    next(e);
  }
});
authRoutes.post('/otp/resend', async (req, res, next) => {
  try {
    const body = resendOtpSchema.parse(req.body);
    res.json(await authService.resendOtp(body.challengeId));
  } catch (e) {
    next(e);
  }
});
authRoutes.get('/me', requireAuth, async (req, res) => {
  const user = await userRepository.findById(req.userId!);
  if (!user) return res.status(404).json({ code: 'USER_NOT_FOUND', message: 'Account not found.' });
  return res.json({ user: authService.publicUser(user) });
});
