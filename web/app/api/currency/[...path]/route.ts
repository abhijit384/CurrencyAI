import { ensureServiceAwake } from '../../../../lib/serviceWake';
import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';
export const maxDuration = 150;
const challengeSchema = z.object({
  purpose: z.enum(['login', 'signup', 'password']),
  challengeId: z.string(),
  emailHint: z.string(),
  expiresAt: z.number(),
  resendAt: z.number(),
  firstLogin: z.boolean().optional(),
});
const options = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};
export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return handle(req, (await ctx.params).path.join('/'));
}
export async function POST(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return handle(req, (await ctx.params).path.join('/'));
}
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return handle(req, (await ctx.params).path.join('/'));
}
async function handle(req: NextRequest, path: string) {
  const jar = await cookies();
  const post = req.method === 'POST';
  const remove = req.method === 'DELETE';
  const respond = (data: unknown, status = 200) =>
    NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
  if ((post || remove) && req.headers.get('origin') !== req.nextUrl.origin)
    return respond({ code: 'FORBIDDEN' }, 403);
  if (Number(req.headers.get('content-length') ?? 0) > 7000000)
    return respond({ code: 'IMAGE_TOO_LARGE' }, 413);
  let body: Record<string, unknown> = {};
  if (post) {
    try {
      const reader = req.body?.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      if (reader) {
        while (true) {
          const part = await reader.read();
          if (part.done) break;
          size += part.value.byteLength;
          if (size > 7000000) {
            await reader.cancel();
            return respond({ code: 'IMAGE_TOO_LARGE' }, 413);
          }
          chunks.push(part.value);
        }
      }
      const value: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      body = z.record(z.string(), z.unknown()).parse(value);
    } catch {
      return respond({ code: 'INVALID_REQUEST' }, 400);
    }
  }
  if (path === 'auth/logout' && post) {
    jar.delete('currencyai_session');
    jar.delete('currencyai_challenge');
    jar.delete('currencyai_reset');
    return respond({ ok: true });
  }
  const oauthStart = /^auth\/oauth\/(google|microsoft)\/start$/.exec(path);
  if (oauthStart && !post) {
    if (req.nextUrl.searchParams.get('client') !== 'web') return respond({ code: 'OAUTH_REQUEST_INVALID' }, 400);
    const origin = process.env.CURRENCYAI_API_URL || 'http://127.0.0.1:5000';
    const target = new URL(`/auth/oauth/${oauthStart[1]}/start`, origin);
    target.searchParams.set('client', 'web');
    return NextResponse.redirect(target, 303);
  }
  const challenge = () => {
    try {
      return challengeSchema.parse(JSON.parse(jar.get('currencyai_challenge')?.value ?? ''));
    } catch {
      return null;
    }
  };
  if (path === 'auth/challenge' && !post) {
    const c = challenge();
    return c
      ? respond({
          purpose: c.purpose,
          emailHint: c.emailHint,
          expiresAt: c.expiresAt,
          resendAt: c.resendAt,
          firstLogin: c.firstLogin === true,
        })
      : respond({ code: 'OTP_EXPIRED' }, 400);
  }
  let target = '';
  if (!post && !remove) {
    target =
      path === 'auth/me'
        ? '/auth/me'
        : path === 'history'
          ? '/web/history'
          : path === 'health'
            ? '/health'
            : '';
  } else {
    const map: Record<string, string> = {
      'auth/login': '/auth/login',
      'auth/signup': '/auth/signup',
      'auth/oauth/exchange': '/auth/oauth/exchange',
      'auth/profile': '/auth/profile',
      'auth/account/delete/request': '/auth/account/delete/request',
      'auth/account/delete/confirm': '/auth/account/delete/confirm',
      'auth/password/forgot': '/auth/password/forgot',
      'support/tickets': '/support/tickets',
      'support/assistant/chat': '/support/assistant/chat',
      scan: '/web/scan',
      history: '/web/history',
    };
    target = map[path] ?? '';
    if (remove && path === 'history') target = '/web/history';
    else if (remove && /^history\/[0-9a-f-]{36}$/i.test(path)) target = '/web/' + path;
    if (path === 'auth/verify' || path === 'auth/otp/resend') {
      const c = challenge();
      if (!c) return respond({ code: 'OTP_EXPIRED' }, 400);
      body =
        path === 'auth/verify'
          ? { challengeId: c.challengeId, code: body.code }
          : { challengeId: c.challengeId };
      target =
        path === 'auth/otp/resend'
          ? '/auth/otp/resend'
          : c.purpose === 'password'
            ? '/auth/password/verify-otp'
            : '/auth/' + c.purpose + '/verify-otp';
    }
    if (path === 'auth/password/reset') {
      const resetToken = jar.get('currencyai_reset')?.value;
      if (!resetToken) return respond({ code: 'OTP_EXPIRED' }, 400);
      target = '/auth/password/reset';
      body = { password: body.password, confirmPassword: body.confirmPassword, resetToken };
    }
  }
  if (!target) return respond({ code: 'NOT_FOUND' }, 404);
  const privateRoute = ['/auth/me', '/auth/profile', '/auth/account/delete/request', '/auth/account/delete/confirm', '/web/scan'].includes(target) || target === '/web/history' || target.startsWith('/web/history/');
  const token = jar.get('currencyai_session')?.value;
  if (privateRoute && !token) return respond({ code: 'UNAUTHORIZED' }, 401);
  const origin = process.env.CURRENCYAI_API_URL || 'http://127.0.0.1:5000';
  try {
    const upstream = new URL(target, origin);
    if (
      process.env.NODE_ENV === 'production' &&
      upstream.protocol !== 'https:' &&
      !['localhost', '127.0.0.1', '[::1]'].includes(upstream.hostname)
    )
      return respond({ code: 'API_UNAVAILABLE' }, 503);
    if (target !== '/health') await ensureServiceAwake(origin, req.signal);
    const response = await fetch(upstream, {
      method: req.method,
      headers: {
        'Content-Type': 'application/json',
        ...(privateRoute ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: post ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      signal: AbortSignal.any([req.signal, AbortSignal.timeout(85000)]),
    });
    const parsed: z.ZodSafeParseResult<Record<string, unknown>> = z
      .record(z.string(), z.unknown())
      .safeParse(await response.json());
    if (!parsed.success) return respond({ code: 'API_UNAVAILABLE' }, 502);
    const value = parsed.data;
    if (!response.ok) {
      if (response.status === 401 && privateRoute) jar.delete('currencyai_session');
      const profileDetails = value.code === 'PROFILE_DETAILS_REQUIRED' ? value.details : undefined;
      const missingFields = z
        .object({ missingFields: z.array(z.enum(['phoneNumber', 'dateOfBirth'])).max(2) })
        .safeParse(profileDetails);
      return respond(
        {
          code: typeof value.code === 'string' ? value.code : 'API_UNAVAILABLE',
          ...(missingFields.success ? { details: missingFields.data } : {}),
        },
        response.status,
      );
    }
    if (['/auth/login', '/auth/signup', '/auth/password/forgot', '/auth/otp/resend', '/auth/oauth/exchange'].includes(target)) {
      const c = z
        .object({
          challengeId: z.string(),
          emailHint: z.string(),
          expiresInSeconds: z.number(),
          resendAvailableInSeconds: z.number(),
        })
        .parse(value);
      const purpose =
        target === '/auth/otp/resend'
          ? challenge()!.purpose
          : target === '/auth/password/forgot'
            ? 'password'
            : target === '/auth/signup'
              ? 'signup'
              : 'login';
      const firstLogin = target === '/auth/oauth/exchange' && value.firstLogin === true;
      jar.set(
        'currencyai_challenge',
        JSON.stringify({
          ...c,
          purpose,
          ...(firstLogin ? { firstLogin: true } : {}),
          expiresAt: Date.now() + c.expiresInSeconds * 1000,
          resendAt: Date.now() + c.resendAvailableInSeconds * 1000,
        }),
        { ...options, maxAge: c.expiresInSeconds },
      );
      return respond({ ...c, ...(firstLogin ? { firstLogin: true } : {}) });
    }
    if (target === '/auth/password/verify-otp') {
      if (typeof value.resetToken !== 'string') return respond({ code: 'API_UNAVAILABLE' }, 502);
      jar.set('currencyai_reset', value.resetToken, { ...options, maxAge: 300 });
      jar.delete('currencyai_challenge');
      return respond({ reset: true });
    }
    if (typeof value.token === 'string') {
      jar.set('currencyai_session', value.token, { ...options, maxAge: 7 * 86400 });
      jar.delete('currencyai_challenge');
      const firstLogin = challenge()?.firstLogin === true;
      return respond({ user: value.user, ...(firstLogin ? { firstLogin: true } : {}) });
    }
    if (target === '/auth/account/delete/confirm') {
      jar.delete('currencyai_session');
      jar.delete('currencyai_challenge');
      jar.delete('currencyai_reset');
      return respond({ ok: true });
    }
    if (target === '/auth/password/reset') jar.delete('currencyai_reset');
    return respond(value);
  } catch {
    return respond({ code: 'API_UNAVAILABLE' }, 503);
  }
}
