import nodemailer from 'nodemailer';
import { appUrl, env } from '../config/env.js';
import { logger } from './logger.js';

const transport = env.SMTP_HOST
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
    })
  : null;

export const emailEnabled = Boolean(transport);
export const appLink = (path: string) => `${appUrl}${path}`;

/**
 * Sends a message with one link. Without SMTP nothing is sent; local development
 * can then return the link in the API answer (SHOW_EMAIL_LINKS).
 */
async function sendLink(to: string, subject: string, intro: string, link: string, outro: string): Promise<{ devLink?: string }> {
  if (transport) {
    await transport.sendMail({ from: env.MAIL_FROM, to, subject, text: `${intro}\n\n${link}\n\n${outro}\n` });
  } else {
    logger.warn(`Email is not set up (SMTP_HOST is empty), so "${subject}" was not sent.`);
  }
  return env.SHOW_EMAIL_LINKS ? { devLink: link } : {};
}

export const sendVerification = (to: string, name: string, token: string) =>
  sendLink(to, 'Confirm your email address', `Hello ${name},\n\nConfirm this address to finish setting up Tessaly:`, appLink(`/verify-email?token=${token}`), 'The link works for 24 hours.');

export const sendPasswordReset = (to: string, name: string, token: string) =>
  sendLink(to, 'Reset your Tessaly password', `Hello ${name},\n\nOpen this link to choose a new password:`, appLink(`/reset-password?token=${token}`), 'It works once, for one hour. If you did not ask for it, ignore this message; your password has not changed.');

export const sendInvitation = (to: string, organization: string, inviter: string, token: string) =>
  sendLink(to, `Join ${organization} on Tessaly`, `${inviter} invited you to ${organization} on Tessaly:`, appLink(`/accept-invitation?token=${token}`), 'The invitation works for 7 days.');
