import nodemailer from 'nodemailer';

export const DEFAULT_GMAIL_SENDER = 'ahmad.ridwan1982@gmail.com';

export function getGmailSenderEmail(): string {
  return process.env.GMAIL_SENDER_EMAIL?.trim() || DEFAULT_GMAIL_SENDER;
}

export function getGmailAppPassword(): string {
  // Strip spaces in case the 16-character Google App Password was pasted with spaces (e.g. "abcd efgh ijkl mnop")
  return (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '').trim();
}

export function isGmailSmtpConfigured(): boolean {
  return Boolean(getGmailSenderEmail() && getGmailAppPassword());
}

export function createGmailTransporter() {
  const user = getGmailSenderEmail();
  const pass = getGmailAppPassword();

  if (!pass) {
    throw new Error(
      `GMAIL_APP_PASSWORD belum dikonfigurasi pada Secrets server untuk akun ${user}.`
    );
  }

  return nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user,
      pass,
    },
  });
}

export async function sendMailViaGmailSmtp(options: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ messageId: string }> {
  const transporter = createGmailTransporter();
  const sender = getGmailSenderEmail();

  const info = await transporter.sendMail({
    from: `"PMO Control Center" <${sender}>`,
    to: options.to,
    subject: options.subject,
    text: options.text,
    html: options.html,
  });

  return { messageId: info.messageId };
}
