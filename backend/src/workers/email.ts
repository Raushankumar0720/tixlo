import { Worker, Job } from 'bullmq';
import nodemailer, { type Transporter } from 'nodemailer';
import QRCode from 'qrcode';
import { redis } from '../config/redis';
import {
  BroadcastEmailJob,
  EMAIL_QUEUE,
  PasswordResetEmailJob,
  TicketEmailJob,
  WaitlistEmailJob,
} from '../config/queue';
import { logger } from '../config/logger';

let cachedTransporter: Transporter | null = null;

function getFromAddress(): string {
  const sender = process.env.SMTP_FROM || process.env.SMTP_USER;
  if (!sender) return '"Tixlo" <tickets@tixlo.local>';
  return sender.includes('<') ? sender : `"Tixlo" <${sender}>`;
}

function getRawSenderEmail(): string {
  const raw = process.env.SMTP_FROM || process.env.SMTP_USER || 'tickets@tixlo.local';
  const match = raw.match(/<([^>]+)>/);
  return match ? match[1] : raw;
}

interface MailPayload {
  to: string;
  subject: string;
  text: string;
  html: string;
  qrPngBuffer?: Buffer | null;
  qrFilename?: string;
}

async function deliverMail(payload: MailPayload): Promise<{ deliveredVia: string; messageId?: string; previewUrl?: string | false }> {
  const fromAddress = getFromAddress();

  if (process.env.EMAIL_WEBHOOK_URL) {
    const res = await fetch(process.env.EMAIL_WEBHOOK_URL.trim(), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        secret: process.env.EMAIL_WEBHOOK_SECRET || '',
        to: payload.to,
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
        qrBase64: payload.qrPngBuffer ? payload.qrPngBuffer.toString('base64') : null,
        qrFilename: payload.qrFilename || null,
      }),
    });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`Email webhook ${res.status}: ${text}`);
    }
    try {
      const parsed = JSON.parse(text) as { ok?: boolean; error?: string };
      if (parsed.ok === false) {
        throw new Error(`Email webhook error: ${parsed.error || text}`);
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Email webhook error:')) throw err;
    }
    return { deliveredVia: 'gmail-webhook' };
  }

  if (process.env.BREVO_API_KEY) {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': process.env.BREVO_API_KEY,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: 'Tixlo', email: getRawSenderEmail() },
        to: [{ email: payload.to }],
        subject: payload.subject,
        htmlContent: payload.html,
        textContent: payload.text,
        ...(payload.qrPngBuffer && payload.qrFilename
          ? { attachment: [{ name: payload.qrFilename, content: payload.qrPngBuffer.toString('base64') }] }
          : {}),
      }),
    });
    if (!res.ok) {
      throw new Error(`Brevo API ${res.status}: ${await res.text()}`);
    }
    const data = (await res.json()) as { messageId?: string };
    return { deliveredVia: 'brevo-api', messageId: data.messageId };
  }

  if (process.env.RESEND_API_KEY) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.SMTP_FROM ? fromAddress : 'Tixlo <onboarding@resend.dev>',
        to: [payload.to],
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
        ...(payload.qrPngBuffer && payload.qrFilename
          ? {
              attachments: [
                {
                  filename: payload.qrFilename,
                  content: payload.qrPngBuffer.toString('base64'),
                  content_id: 'tixlo-qr',
                },
              ],
            }
          : {}),
      }),
    });
    if (!res.ok) {
      throw new Error(`Resend API ${res.status}: ${await res.text()}`);
    }
    const data = (await res.json()) as { id?: string };
    return { deliveredVia: 'resend-api', messageId: data.id };
  }

  const transporter = await getTransporter();
  if (!transporter) {
    return { deliveredVia: 'console' };
  }

  const info = await transporter.sendMail({
    from: fromAddress,
    to: payload.to,
    subject: payload.subject,
    text: payload.text,
    html: payload.html,
    ...(payload.qrPngBuffer && payload.qrFilename
      ? {
          attachments: [
            {
              filename: payload.qrFilename,
              content: payload.qrPngBuffer,
              cid: 'tixlo-qr',
            },
          ],
        }
      : {}),
  });

  return {
    deliveredVia: 'smtp',
    messageId: info.messageId,
    previewUrl: nodemailer.getTestMessageUrl(info),
  };
}

async function getTransporter(): Promise<Transporter | null> {
  if (cachedTransporter) return cachedTransporter;

  if (
    process.env.SMTP_HOST &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS &&
    !process.env.SMTP_PASS.includes('your_16_char')
  ) {
    cachedTransporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    return cachedTransporter;
  }

  try {
    const testAccount = await nodemailer.createTestAccount();
    cachedTransporter = nodemailer.createTransport({
      host: testAccount.smtp.host,
      port: testAccount.smtp.port,
      secure: testAccount.smtp.secure,
      auth: { user: testAccount.user, pass: testAccount.pass },
    });
    logger.info({ user: testAccount.user }, 'Initialized Nodemailer Ethereal test account');
    return cachedTransporter;
  } catch {
    logger.warn('Ethereal unavailable (offline); using console transport for ticket emails');
    return null;
  }
}

export async function sendPasswordResetEmailDirect(data: PasswordResetEmailJob) {
  const { to, name, resetUrl } = data;
  const result = await deliverMail({
    to,
    subject: 'Reset your Tixlo password',
    text: `Hi ${name},\n\nClick the link below to reset your Tixlo password (valid for 1 hour):\n${resetUrl}\n\nIf you didn't request this, you can safely ignore this email.`,
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:20px;border:1px solid #e2e8f0;border-radius:12px;">
        <h2 style="margin-top:0;color:#4f46e5;">Reset your Tixlo password</h2>
        <p>Hi <strong>${name}</strong>,</p>
        <p>We received a request to reset the password for your organiser account. This link is valid for <strong>1 hour</strong>.</p>
        <p style="margin:20px 0;"><a href="${resetUrl}" style="display:inline-block;background:#7c3aed;color:#fff;padding:11px 20px;border-radius:8px;text-decoration:none;font-weight:600;">Reset Password</a></p>
        <p style="font-size:12px;color:#64748b;">If you didn't request this, you can safely ignore this email.</p>
      </div>
    `,
  });
  logger.info({ to, deliveredVia: result.deliveredVia }, 'Sent password reset email');
  return result;
}

export async function sendWaitlistEmailDirect(data: WaitlistEmailJob) {
  const { to, buyerName, eventTitle, tierName, eventSlug } = data;
  if (!to.includes('@')) {
    logger.info({ to, eventTitle, tierName, eventSlug }, '📧 [Console Waitlist Alert] Spot opened');
    return { deliveredVia: 'console' };
  }
  const link = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/e/${eventSlug}?waitlist=true`;
  return deliverMail({
    to,
    subject: `A spot opened for ${eventTitle} (${tierName})!`,
    text: `Hi ${buyerName},\n\nGood news! A ticket spot just opened up for ${eventTitle} — ${tierName}.\n\nBook now before it sells out: ${link}`,
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:20px;border:1px solid #e2e8f0;border-radius:12px;">
        <h2 style="margin-top:0;color:#4f46e5;">Spot Available — ${eventTitle}</h2>
        <p>Hi <strong>${buyerName}</strong>,</p>
        <p>A ticket just became available for <strong>${tierName}</strong>.</p>
        <p><a href="${link}" style="display:inline-block;background:#7c3aed;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600;">Book Ticket Now</a></p>
      </div>
    `,
  });
}

export async function sendBroadcastEmailDirect(data: BroadcastEmailJob) {
  const { to, buyerName, eventTitle, subject, message } = data;
  if (!to.includes('@')) {
    logger.info({ to, eventTitle, subject }, '📧 [Console Broadcast] Event update');
    return { deliveredVia: 'console' };
  }
  return deliverMail({
    to,
    subject: `[${eventTitle}] ${subject}`,
    text: `Hi ${buyerName},\n\n${message}\n\n— ${eventTitle} Team via Tixlo`,
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:20px;border:1px solid #e2e8f0;border-radius:12px;">
        <h2 style="margin-top:0;color:#4f46e5;">${eventTitle} — Update</h2>
        <p>Hi <strong>${buyerName}</strong>,</p>
        <p style="white-space:pre-line;color:#334155;font-size:14px;">${message.replace(/</g, '&lt;')}</p>
        <p style="font-size:12px;color:#64748b;margin-top:16px;">Sent by the event organizer via Tixlo.</p>
      </div>
    `,
  });
}

export async function sendTicketEmailDirect(data: TicketEmailJob) {
  const { bookingId, buyerName, buyerContact, eventTitle, ticketName, quantity = 1, amount, qrPayload } = data;

  if (!buyerContact.includes('@')) {
    logger.info(
      { bookingId, buyerContact, eventTitle, ticketName, quantity, amount, qrPayload },
      '📧 [Console Ticket Delivery] Ticket confirmed',
    );
    return { deliveredVia: 'console' };
  }

  let qrPngBuffer: Buffer | null = null;
  try {
    qrPngBuffer = await QRCode.toBuffer(qrPayload, {
      width: 260,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    });
  } catch {
    qrPngBuffer = null;
  }

  const result = await deliverMail({
    to: buyerContact,
    subject: `Your Ticket for ${eventTitle} (${ticketName} x${quantity})`,
    text: `Hi ${buyerName},\n\nYour booking (${bookingId}) for ${eventTitle} - ${ticketName} (Quantity: ${quantity}, Total: ₹${amount}) is confirmed!\n\nOffline QR Token:\n${qrPayload}\n\nShow this QR at the gate.`,
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:20px;border:1px solid #e2e8f0;border-radius:12px;">
        <h2 style="margin-top:0;color:#4f46e5;">Tixlo — Ticket Confirmed</h2>
        <p>Hi <strong>${buyerName}</strong>,</p>
        <p>Your booking for <strong>${eventTitle}</strong> is confirmed:</p>
        <ul style="padding-left:18px;color:#334155;font-size:14px;">
          <li><strong>Tier:</strong> ${ticketName}</li>
          <li><strong>Quantity:</strong> ${quantity} ticket${quantity > 1 ? 's' : ''}</li>
          <li><strong>Total Paid:</strong> ₹${amount}</li>
          <li><strong>Booking ID:</strong> <code>${bookingId}</code></li>
        </ul>
        ${
          qrPngBuffer
            ? `<div style="text-align:center;margin:16px 0;"><img src="cid:tixlo-qr" alt="Gate QR Pass" style="width:200px;height:200px;border-radius:10px;border:1px solid #e2e8f0;" /></div>`
            : ''
        }
        <div style="background:#f8fafc;padding:12px;border-radius:8px;word-break:break-all;font-family:monospace;font-size:12px;margin-top:12px;">
          ${qrPayload}
        </div>
        <p style="font-size:12px;color:#64748b;margin-top:16px;">Show your QR code or token at the event gate.</p>
      </div>
    `,
    qrPngBuffer,
    qrFilename: `ticket-${bookingId.slice(0, 8)}.png`,
  });

  logger.info(
    {
      bookingId,
      to: buyerContact,
      deliveredVia: result.deliveredVia,
      messageId: result.messageId,
      previewUrl: result.previewUrl,
    },
    'Sent ticket confirmation email',
  );
  return result;
}

export function startEmailWorker() {
  const worker = new Worker<TicketEmailJob | BroadcastEmailJob | WaitlistEmailJob | PasswordResetEmailJob>(
    EMAIL_QUEUE,
    async (job: Job<TicketEmailJob | BroadcastEmailJob | WaitlistEmailJob | PasswordResetEmailJob>) => {
      if (job.name === 'send-password-reset') {
        return sendPasswordResetEmailDirect(job.data as PasswordResetEmailJob);
      }
      if (job.name === 'send-waitlist') {
        return sendWaitlistEmailDirect(job.data as WaitlistEmailJob);
      }
      if (job.name === 'send-broadcast') {
        return sendBroadcastEmailDirect(job.data as BroadcastEmailJob);
      }
      return sendTicketEmailDirect(job.data as TicketEmailJob);
    },
    {
      connection: redis,
      concurrency: 2,
      drainDelay: 30,
      stalledInterval: 120000,
    },
  );

  worker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err: err.message }, 'Email worker job failed');
  });

  return worker;
}
