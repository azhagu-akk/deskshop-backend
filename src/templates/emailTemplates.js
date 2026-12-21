import { env } from '../config/env.js';

const wrapLayout = (title, bodyHtml) => `
<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title}</title>
  </head>
  <body style="margin:0;padding:24px;background:#f1f5f9;font-family:Inter,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
      <tr>
        <td style="background:#4f46e5;padding:20px 28px;color:#ffffff;">
          <h1 style="margin:0;font-size:18px;font-weight:700;">${env.APP_NAME}</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;font-size:14px;line-height:1.6;">
          ${bodyHtml}
        </td>
      </tr>
      <tr>
        <td style="padding:16px 28px;background:#f8fafc;color:#64748b;font-size:12px;border-top:1px solid #e2e8f0;">
          If you did not request this email, you can safely ignore it.
        </td>
      </tr>
    </table>
  </body>
</html>
`;

const ctaButton = (label, url) =>
  `<p style="margin:24px 0;"><a href="${url}" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 24px;border-radius:10px;">${label}</a></p>`;

export const emailVerificationTemplate = ({ name, verifyUrl }) => ({
  subject: `Verify your email — ${env.APP_NAME}`,
  text: `Hi ${name}, verify your email by visiting: ${verifyUrl} (valid for 24 hours).`,
  html: wrapLayout(
    'Verify your email',
    `
      <h2 style="margin:0 0 12px;font-size:20px;">Welcome, ${name}!</h2>
      <p>Thanks for joining <strong>${env.APP_NAME}</strong>. Please confirm your email address to activate all account features.</p>
      ${ctaButton('Verify Email Address', verifyUrl)}
      <p style="font-size:12px;color:#64748b;">Or copy this link into your browser:<br /><span style="word-break:break-all;">${verifyUrl}</span></p>
      <p style="font-size:12px;color:#64748b;">This link expires in 24 hours.</p>
    `
  ),
});

export const passwordResetTemplate = ({ name, resetUrl }) => ({
  subject: `Reset your password — ${env.APP_NAME}`,
  text: `Hi ${name}, reset your password using this link: ${resetUrl} (valid for 30 minutes).`,
  html: wrapLayout(
    'Reset your password',
    `
      <h2 style="margin:0 0 12px;font-size:20px;">Password Reset Request</h2>
      <p>Hi ${name}, we received a request to reset your password.</p>
      ${ctaButton('Reset Password', resetUrl)}
      <p style="font-size:12px;color:#64748b;">Or copy this link into your browser:<br /><span style="word-break:break-all;">${resetUrl}</span></p>
      <p style="font-size:12px;color:#64748b;">This link expires in 30 minutes and can only be used once.</p>
    `
  ),
});

export const registrationWelcomeTemplate = ({ name, role }) => ({
  subject: `Welcome to ${env.APP_NAME}`,
  text: `Hi ${name}, your ${role} account has been created.`,
  html: wrapLayout(
    'Welcome',
    `
      <h2 style="margin:0 0 12px;font-size:20px;">Your account is ready, ${name}</h2>
      <p>You registered as a <strong>${role === 'owner' ? 'Space Owner' : 'Member'}</strong> on ${env.APP_NAME}.</p>
      ${
        role === 'owner'
          ? '<p>Your business profile is currently <strong>pending admin verification</strong>. Once verified, you will be able to publish workspaces and manage live bookings.</p>'
          : '<p>You can now discover workspaces, check live availability, and send booking requests.</p>'
      }
      ${ctaButton('Open Dashboard', env.CLIENT_URL)}
    `
  ),
});
