import nodemailer from 'nodemailer';
import { env } from './env.js';
import { logger } from './logger.js';

let transporter = null;

const parseSender = (fromValue = '') => {
  const raw = String(fromValue || '').trim();
  const match = raw.match(/^(?:"?([^"<]+?)"?\s*)?<([^>]+)>$/);
  if (match) {
    return {
      name: (match[1] || env.APP_NAME || 'DeskShop').trim(),
      email: match[2].trim(),
    };
  }
  if (raw.includes('@')) {
    return { name: env.APP_NAME || 'DeskShop', email: raw };
  }
  if (env.SMTP_USER && env.SMTP_USER.includes('@')) {
    return { name: env.APP_NAME || 'DeskShop', email: env.SMTP_USER.trim() };
  }
  return { name: env.APP_NAME || 'DeskShop', email: 'no-reply@deskshop.local' };
};

if (env.isBrevoConfigured) {
  logger.info('Brevo HTTP email API configured (HTTPS port 443).');
} else if (env.isSmtpConfigured) {
  transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });
  logger.info('Nodemailer SMTP transporter configured.');
} else {
  logger.warn('Email credentials not configured. Emails will be logged safely in development.');
}

const sendViaBrevo = async ({ to, subject, html, text }) => {
  const sender = parseSender(env.EMAIL_FROM);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': env.BREVO_API_KEY.trim(),
      },
      body: JSON.stringify({
        sender,
        to: [{ email: to }],
        subject,
        ...(html ? { htmlContent: html } : {}),
        ...(text ? { textContent: text } : {}),
      }),
      signal: controller.signal,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      logger.error('Brevo email API failed', {
        to,
        subject,
        status: response.status,
        message: data?.message || response.statusText,
      });
      return { status: 'failed', reason: data?.message || `Brevo HTTP ${response.status}` };
    }

    return { status: 'sent', messageId: data?.messageId };
  } catch (err) {
    logger.error('Failed to send email via Brevo', { to, subject, message: err.message });
    return { status: 'failed', reason: err.message };
  } finally {
    clearTimeout(timeout);
  }
};

export const sendEmail = async ({ to, subject, html, text }) => {
  if (!to) {
    return { status: 'skipped', reason: 'missing_recipient' };
  }

  // Prefer Brevo HTTP API over SMTP (works on Render free tier where ports 25/465/587 are blocked)
  if (env.isBrevoConfigured) {
    return sendViaBrevo({ to, subject, html, text });
  }

  if (!transporter) {
    if (!env.isTest) {
      logger.info('[DEV EMAIL PREVIEW]', { to, subject, textPreview: text?.slice(0, 200) });
    }
    return { status: 'skipped', reason: 'email_not_configured' };
  }

  try {
    const info = await transporter.sendMail({
      from: env.EMAIL_FROM,
      to,
      subject,
      html,
      text,
    });
    return { status: 'sent', messageId: info.messageId };
  } catch (err) {
    logger.error('Failed to send email', { to, subject, message: err.message });
    return { status: 'failed', reason: err.message };
  }
};

export const sendEmailInBackground = (payload) => {
  sendEmail(payload).catch((err) => {
    logger.error('Background email dispatch failed', {
      to: payload?.to,
      subject: payload?.subject,
      message: err?.message,
    });
  });
};
