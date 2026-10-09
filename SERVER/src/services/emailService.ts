import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env.js';

export interface OtpEmail {
  to: string;
  code: string;
  purpose: 'signup' | 'login' | 'password_reset' | 'account_deletion';
}
export interface SupportTicketEmail {
  caseId: string;
  name: string;
  email: string;
  category: string;
  message: string;
}
export interface SupportEmailMessage {
  purpose: 'support-ticket' | 'customer-acknowledgement';
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: { address: string; name: string };
}

type DeliveryOverride = (message: OtpEmail) => Promise<void>;
export type SupportDeliveryOverride = (message: SupportEmailMessage) => Promise<void>;
let deliveryOverride: DeliveryOverride | null = null;
let supportDeliveryOverride: SupportDeliveryOverride | null = null;
let transporter: Transporter | null = null;

function unavailable() {
  return Object.assign(new Error('Email verification is temporarily unavailable.'), {
    status: 503,
    code: 'EMAIL_SERVICE_UNAVAILABLE',
  });
}

const provider = () => env.EMAIL_PROVIDER ?? (env.NODE_ENV === 'production' || env.BREVO_API_KEY ? 'brevo' : 'smtp');
const configured = () => Boolean(env.EMAIL_FROM && (provider() === 'brevo' ? env.BREVO_API_KEY : env.SMTP_HOST));

async function deliverSupportEmail(message: SupportEmailMessage) {
  if (supportDeliveryOverride) return supportDeliveryOverride(message);
  if (provider() === 'brevo') {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', accept: 'application/json', 'api-key': env.BREVO_API_KEY! },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        sender: { email: env.EMAIL_FROM, name: env.EMAIL_FROM_NAME },
        to: [{ email: message.to }],
        ...(message.replyTo ? { replyTo: { email: message.replyTo.address, name: message.replyTo.name } } : {}),
        subject: message.subject,
        textContent: message.text,
        htmlContent: message.html,
      }),
    });
    if (!response.ok) throw unavailable();
    await response.body?.cancel();
    return;
  }
  transporter ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
    auth: env.SMTP_USER && env.SMTP_PASS ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  });
  await transporter.sendMail({
    from: env.EMAIL_FROM,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
    ...(message.replyTo ? { replyTo: { address: message.replyTo.address, name: message.replyTo.name } } : {}),
  });
}

export const emailService = {
  ensureAvailable() {
    if (!deliveryOverride && !configured()) throw unavailable();
  },
  get configured() {
    return configured();
  },
  setDeliveryForTests(delivery: DeliveryOverride | null) {
    if (env.NODE_ENV !== 'test') throw new Error('TEST_DELIVERY_OVERRIDE_NOT_ALLOWED');
    deliveryOverride = delivery;
  },
  setSupportDeliveryForTests(delivery: SupportDeliveryOverride | null) {
    if (env.NODE_ENV !== 'test') throw new Error('TEST_DELIVERY_OVERRIDE_NOT_ALLOWED');
    supportDeliveryOverride = delivery;
  },
  async sendOtp(message: OtpEmail) {
    if (deliveryOverride) return deliveryOverride(message);
    if (!configured()) throw unavailable();
    const action =
      message.purpose === 'signup'
        ? 'Email Verification'
        : message.purpose === 'login'
          ? 'Login Verification'
          : message.purpose === 'account_deletion'
            ? 'Account Deletion Confirmation'
            : 'Password Reset';
    const content = {
        subject: `CurrencyAI ${action}`,
        text: `CurrencyAI\n\n${action}\n\nYour CurrencyAI verification code is: ${message.code}\n\nThis code expires in 5 minutes.\n\nIf you did not request this code, you can ignore this email.`,
        html: `<main style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#102019"><h1 style="color:#128254">CurrencyAI</h1><h2>${action}</h2><p>Your CurrencyAI verification code is:</p><p style="font-size:32px;font-weight:700;letter-spacing:8px" aria-label="Verification code ${message.code.split('').join(' ')}">${message.code}</p><p>This code expires in 5 minutes.</p><p>If you did not request this code, you can ignore this email.</p></main>`,
    };
    try {
      if (provider() === 'brevo') {
        const response = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', accept: 'application/json', 'api-key': env.BREVO_API_KEY! },
          signal: AbortSignal.timeout(10000),
          body: JSON.stringify({ sender: { email: env.EMAIL_FROM, name: env.EMAIL_FROM_NAME },
            to: [{ email: message.to }], subject: content.subject, textContent: content.text, htmlContent: content.html }),
        });
        // Do not log provider bodies: they can contain recipient/OTP content.
        if (!response.ok) throw unavailable();
        await response.body?.cancel();
        return;
      }
    transporter ??= nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
      auth:
        env.SMTP_USER && env.SMTP_PASS ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    });
      await transporter.sendMail({ ...content, from: env.EMAIL_FROM, to: message.to });
    } catch { throw unavailable(); }

  },
  async sendSupportTicket(ticket: SupportTicketEmail) {
    if (!supportDeliveryOverride && !configured()) throw unavailable();
    const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]!);
    const content = {
      subject: `CurrencyAI support case ${ticket.caseId}`,
      text: [
        'CurrencyAI customer care ticket',
        `Case ID: ${ticket.caseId}`,
        `Name: ${ticket.name}`,
        `Reply email: ${ticket.email}`,
        `Category: ${ticket.category}`,
        '',
        ticket.message,
      ].join('\n'),
      html: `<main style="font-family:Arial,sans-serif;max-width:640px;margin:auto;color:#102019"><h1>CurrencyAI customer care</h1><p><strong>Case ID:</strong> ${escapeHtml(ticket.caseId)}</p><p><strong>Name:</strong> ${escapeHtml(ticket.name)}</p><p><strong>Reply email:</strong> ${escapeHtml(ticket.email)}</p><p><strong>Category:</strong> ${escapeHtml(ticket.category)}</p><h2>Message</h2><p style="white-space:pre-wrap">${escapeHtml(ticket.message)}</p></main>`,
    };
    try {
      await deliverSupportEmail({
        purpose: 'support-ticket',
        to: 'noreplycurrencyai@gmail.com',
        subject: content.subject,
        text: content.text,
        html: content.html,
        replyTo: { address: ticket.email, name: ticket.name },
      });
    } catch {
      throw unavailable();
    }

    let customerConfirmationSent = false;
    const acknowledgementText = [
      'CurrencyAI customer care received your support request.',
      `Case ID: ${ticket.caseId}`,
      'Please keep this case ID for follow-up. Customer care will review your request.',
      'Never reply with passwords or one-time verification codes.',
    ].join('\n\n');
    const acknowledgementHtml = `<main style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#102019"><h1 style="color:#128254">CurrencyAI customer care</h1><p>We received your support request.</p><p><strong>Case ID:</strong> ${escapeHtml(ticket.caseId)}</p><p>Please keep this case ID for follow-up. Customer care will review your request.</p><p>Never reply with passwords or one-time verification codes.</p></main>`;
    try {
      await deliverSupportEmail({
        purpose: 'customer-acknowledgement',
        to: ticket.email,
        subject: `CurrencyAI received your support request — ${ticket.caseId}`,
        text: acknowledgementText,
        html: acknowledgementHtml,
      });
      customerConfirmationSent = true;
    } catch {
      // The customer-care ticket is already delivered. Do not turn it into a
      // failed submission or cause duplicate tickets when only the receipt fails.
      console.warn('[CurrencyAI Support] customer-acknowledgement-failed', { reason: 'EMAIL_DELIVERY_FAILED' });
    }
    return { customerConfirmationSent };
  },
};
