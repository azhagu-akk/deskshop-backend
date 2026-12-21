import nodemailer from 'nodemailer';
import { env } from './env.js';
import { logger } from './logger.js';

let transporter = null;

if (env.isSmtpConfigured) {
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
  logger.warn('SMTP credentials not configured. Emails will be logged safely in development.');
}

export const sendEmail = async ({ to, subject, html, text }) => {
  if (!to) {
    return { status: 'skipped', reason: 'missing_recipient' };
  }

  if (!transporter) {
    if (!env.isTest) {
      logger.info('[DEV EMAIL PREVIEW]', { to, subject, textPreview: text?.slice(0, 200) });
    }
    return { status: 'skipped', reason: 'smtp_not_configured' };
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
