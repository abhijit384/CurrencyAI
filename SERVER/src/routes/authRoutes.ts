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
import { oauthService } from '../services/oauthService.js';
import { accountDeletionService } from '../services/accountDeletionService.js';
import type { OAuthProvider } from '../repositories/oauthRepository.js';
export const authRoutes = Router();
authRoutes.use(authRateLimit(120));
authRoutes.post(['/signup', '/login', '/otp/resend', '/password/forgot'], authRateLimit(60));
authRoutes.post(['/account/delete/request', '/account/delete/confirm'], authRateLimit(10));

const providerFromPath = (value: string): OAuthProvider | null =>
  value === 'google' || value === 'microsoft' ? value : null;
authRoutes.get('/oauth/:provider/start', async (req, res, next) => {
  const provider = providerFromPath(req.params.provider ?? '');
  const client = req.query.client === 'web' || req.query.client === 'mobile' ? req.query.client : null;
  try {
    if (!provider || !client) return res.status(400).json({ code: 'OAUTH_REQUEST_INVALID' });
    res.redirect(302, await oauthService.start(provider, client));
  } catch (error) {
    if (provider && client) {
      const target = new URL(client === 'web'
        ? 'https://currency-ai-six.vercel.app/auth/oauth/callback'
        : 'currencyai://auth/callback');
      target.searchParams.set('error', 'OAUTH_PROVIDER_UNAVAILABLE');
      return res.redirect(303, target.toString());
    }
    return next(error);
  }
});
authRoutes.get('/oauth/:provider/callback', async (req, res, next) => {
  const provider = providerFromPath(req.params.provider ?? '');
  if (!provider) return res.status(404).send('Sign-in could not be completed. Return to CurrencyAI and try again.');
  try {
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    if (!state) return res.status(400).send('Sign-in could not be completed. Return to CurrencyAI and try again.');
    const saved = await oauthService.callback(provider, state, code);
    const target = new URL(saved.redirectUri);
    target.searchParams.set('code', saved.code);
    return res.redirect(303, target.toString());
  } catch (error) {
    const value = error as { code?: string; redirectUri?: string };
    const errorCode = ['ACCOUNT_LINK_REQUIRED', 'OAUTH_PROVIDER_UNAVAILABLE', 'OAUTH_STATE_INVALID', 'OAUTH_IDENTITY_INVALID'].includes(value.code ?? '')
      ? value.code! : 'OAUTH_PROVIDER_UNAVAILABLE';
    if (value.redirectUri === 'https://currency-ai-six.vercel.app/auth/oauth/callback' || value.redirectUri === 'currencyai://auth/callback') {
      const target = new URL(value.redirectUri);
      target.searchParams.set('error', errorCode);
      return res.redirect(303, target.toString());
    }
    return res.status(400).send('Sign-in could not be completed. Return to CurrencyAI and try again.');
  }
});
authRoutes.post('/oauth/exchange', async (req, res, next) => {
  try {
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const client = req.body?.client === 'web' || req.body?.client === 'mobile' ? req.body.client : null;
    if (!code || code.length > 256 || !client) return res.status(400).json({ code: 'OAUTH_EXCHANGE_INVALID' });
    res.json(await oauthService.exchange(code, client));
  } catch (error) { next(error); }
});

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
authRoutes.post('/account/delete/request', requireAuth, async (req, res, next) => {
  try { res.json(await accountDeletionService.request(req.userId!)); }
  catch (error) { next(error); }
});
authRoutes.post('/account/delete/confirm', requireAuth, async (req, res, next) => {
  try {
    const body = verifyOtpSchema.parse(req.body);
    res.json(await accountDeletionService.confirm(req.userId!, body.challengeId, body.code));
  } catch (error) { next(error); }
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
