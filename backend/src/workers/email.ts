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
      <div style="font-family:'Space Grotesk',sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#0A0A0A;color:#FAFAF7;border:1px solid #2A2A26;border-radius:12px;">
        <div style="font-family:'IBM Plex Mono',monospace;font-size:11px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:#A8A89E;margin-bottom:8px;">TIXLO</div>
        <h2 style="margin:0 0 12px 0;color:#FAFAF7;font-size:22px;">Reset your password</h2>
        <p style="color:#FAFAF7;font-size:14px;line-height:1.6;">Hi <strong>${name}</strong>,</p>
        <p style="color:#A8A89E;font-size:14px;line-height:1.6;">We received a request to reset the password for your organiser account. This link is valid for <strong style="color:#FAFAF7;">1 hour</strong>.</p>
        <p style="margin:24px 0;"><a href="${resetUrl}" style="display:inline-block;background:#C6F135;color:#0A0A0A;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:700;font-size:14px;">Reset Password</a></p>
        <div style="border-top:2px dashed #2A2A26;margin:16px 0;"></div>
        <p style="font-size:12px;color:#A8A89E;margin:0;">If you didn't request this, you can safely ignore this email.</p>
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
      <div style="font-family:'Space Grotesk',sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#0A0A0A;color:#FAFAF7;border:1px solid #2A2A26;border-radius:12px;">
        <div style="font-family:'IBM Plex Mono',monospace;font-size:11px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:#C6F135;margin-bottom:8px;">SPOT AVAILABLE</div>
        <h2 style="margin:0 0 12px 0;color:#FAFAF7;font-size:22px;">${eventTitle}</h2>
        <p style="color:#FAFAF7;font-size:14px;">Hi <strong>${buyerName}</strong>,</p>
        <p style="color:#A8A89E;font-size:14px;">A ticket just became available for <strong style="color:#FAFAF7;">${tierName}</strong>.</p>
        <p style="margin:24px 0;"><a href="${link}" style="display:inline-block;background:#C6F135;color:#0A0A0A;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:700;font-size:14px;">Book Ticket Now</a></p>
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
      <div style="font-family:'Space Grotesk',sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#0A0A0A;color:#FAFAF7;border:1px solid #2A2A26;border-radius:12px;">
        <div style="font-family:'IBM Plex Mono',monospace;font-size:11px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:#A8A89E;margin-bottom:8px;">EVENT UPDATE</div>
        <h2 style="margin:0 0 12px 0;color:#FAFAF7;font-size:22px;">${eventTitle}</h2>
        <p style="color:#FAFAF7;font-size:14px;">Hi <strong>${buyerName}</strong>,</p>
        <p style="white-space:pre-line;color:#FAFAF7;font-size:14px;line-height:1.6;">${message.replace(/</g, '&lt;')}</p>
        <div style="border-top:2px dashed #2A2A26;margin:16px 0;"></div>
        <p style="font-size:12px;color:#A8A89E;margin:0;">Sent by the event organizer via Tixlo.</p>
      </div>
    `,
  });
}

export async function sendTicketEmailDirect(data: TicketEmailJob) {
  const {
    bookingId,
    buyerName,
    buyerContact,
    eventTitle,
    ticketName,
    quantity = 1,
    amount,
    qrPayload,
    eventDate,
    venue,
  } = data;

  const cleanEventTitle = eventTitle.replace(/\s*(['’])\s*/g, '$1').replace(/\s{2,}/g, ' ').trim();

  if (!buyerContact.includes('@')) {
    logger.info(
      { bookingId, buyerContact, eventTitle: cleanEventTitle, ticketName, quantity, amount, qrPayload },
      '📧 [Console Ticket Delivery] Ticket confirmed',
    );
    return { deliveredVia: 'console' };
  }

  let qrPngBuffer: Buffer | null = null;
  try {
    qrPngBuffer = await QRCode.toBuffer(qrPayload, {
      width: 260,
      margin: 2,
      color: { dark: '#000000', light: '#FFFFFF' },
    });
  } catch {
    qrPngBuffer = null;
  }

  const apiPublicUrl = (process.env.API_PUBLIC_URL || 'https://ticketforge-vejh.onrender.com').replace(/\/+$/, '');
  const qrImageUrl = `${apiPublicUrl}/api/bookings/qr.png?token=${encodeURIComponent(qrPayload)}`;

  let calendarUrl: string | null = null;
  if (eventDate) {
    const start = new Date(eventDate);
    if (!Number.isNaN(start.getTime())) {
      const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
      const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
      calendarUrl =
        `https://calendar.google.com/calendar/render?action=TEMPLATE` +
        `&text=${encodeURIComponent(cleanEventTitle)}` +
        `&dates=${fmt(start)}/${fmt(end)}` +
        (venue ? `&location=${encodeURIComponent(venue)}` : '') +
        `&details=${encodeURIComponent(`Booking ID: ${bookingId}\nTier: ${ticketName} (x${quantity})`)}`;
    }
  }

  const result = await deliverMail({
    to: buyerContact,
    subject: `Your Ticket for ${cleanEventTitle} (${ticketName} x${quantity})`,
    text:
      `Hi ${buyerName},\n\nYour booking (${bookingId}) for ${cleanEventTitle} - ${ticketName} (Quantity: ${quantity}, Total: ₹${amount}) is confirmed!\n\n` +
      `View QR Pass: ${qrImageUrl}\n` +
      (calendarUrl ? `Add to Google Calendar: ${calendarUrl}\n` : '') +
      `\nOffline QR Token:\n${qrPayload}\n\nShow this QR at the gate.`,
    html: `
      <div style="font-family:'Space Grotesk',sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#0A0A0A;color:#FAFAF7;border:1px solid #2A2A26;border-radius:12px;">
        <div style="font-family:'IBM Plex Mono',monospace;font-size:11px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:#C6F135;margin-bottom:8px;">ADMIT ONE · CONFIRMED</div>
        <h2 style="margin:0 0 12px 0;color:#FAFAF7;font-size:22px;">${cleanEventTitle}</h2>
        <p style="color:#FAFAF7;font-size:14px;">Hi <strong>${buyerName}</strong>,</p>
        <p style="color:#A8A89E;font-size:14px;">Your pass is confirmed:</p>
        <ul style="padding-left:18px;color:#FAFAF7;font-size:14px;line-height:1.8;">
          <li><span style="color:#A8A89E;">Tier:</span> <strong>${ticketName}</strong></li>
          <li><span style="color:#A8A89E;">Quantity:</span> ${quantity} ticket${quantity > 1 ? 's' : ''}</li>
          <li><span style="color:#A8A89E;">Total Paid:</span> ₹${amount}</li>
          <li><span style="color:#A8A89E;">Booking ID:</span> <code style="font-family:'IBM Plex Mono',monospace;font-size:12px;color:#C6F135;">${bookingId}</code></li>
        </ul>
        <div style="border-top:2px dashed #2A2A26;margin:18px 0;"></div>
        <div style="text-align:center;margin:16px 0;">
          <img src="${qrImageUrl}" alt="Gate QR Pass" width="200" height="200" style="display:inline-block;width:200px;height:200px;border-radius:8px;border:1px solid #2A2A26;background:#FFFFFF;padding:8px;" />
        </div>
        ${
          calendarUrl
            ? `<div style="text-align:center;margin:16px 0;">
                <a href="${calendarUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#C6F135;color:#0A0A0A;padding:11px 20px;border-radius:999px;text-decoration:none;font-weight:700;font-size:13px;">Add to Google Calendar</a>
              </div>`
            : ''
        }
        <div style="background:#141412;border:1px solid #2A2A26;color:#A8A89E;padding:12px;border-radius:8px;word-break:break-all;font-family:'IBM Plex Mono',monospace;font-size:11px;margin-top:12px;">
          ${qrPayload}
        </div>
        <p style="font-size:12px;color:#A8A89E;margin-top:16px;margin-bottom:0;">Show your QR code or token at the event gate. A PNG copy is also attached for offline access.</p>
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

import { prisma } from '../lib/prisma';
import { getBackoffMs } from '../services/emailOutbox';

export type DeliverOutboxResult =
  | { skipped: true }
  | { skipped: false; status: 'SENT'; deliveredVia: string; messageId?: string }
  | { skipped: false; status: 'PENDING' | 'FAILED'; error: string };

/**
 * Atomically claim an EmailOutbox row and attempt delivery.
 * Safe against concurrent workers / duplicate BullMQ jobs.
 */
export async function deliverOutboxRow(
  id: string,
  deps: {
    client?: typeof prisma;
    senders?: {
      TICKET?: (p: TicketEmailJob) => Promise<{ deliveredVia: string; messageId?: string }>;
      BROADCAST?: (p: BroadcastEmailJob) => Promise<{ deliveredVia: string; messageId?: string }>;
      WAITLIST?: (p: WaitlistEmailJob) => Promise<{ deliveredVia: string; messageId?: string }>;
      PASSWORD_RESET?: (p: PasswordResetEmailJob) => Promise<{ deliveredVia: string; messageId?: string }>;
    };
    now?: Date;
  } = {},
): Promise<DeliverOutboxResult> {
  const client = deps.client ?? prisma;
  const now = deps.now ?? new Date();

  const claim = await client.emailOutbox.updateMany({
    where: {
      id,
      status: { in: ['PENDING', 'FAILED'] },
      nextRetryAt: { lte: now },
    },
    data: {
      status: 'SENDING',
      attempts: { increment: 1 },
    },
  });

  if (claim.count === 0) {
    return { skipped: true };
  }

  const row = await client.emailOutbox.findUnique({ where: { id } });
  if (!row) {
    return { skipped: true };
  }

  try {
    let result: { deliveredVia: string; messageId?: string };
    switch (row.kind) {
      case 'TICKET':
        result = await (deps.senders?.TICKET ?? sendTicketEmailDirect)(row.payload as unknown as TicketEmailJob);
        break;
      case 'BROADCAST':
        result = await (deps.senders?.BROADCAST ?? sendBroadcastEmailDirect)(
          row.payload as unknown as BroadcastEmailJob,
        );
        break;
      case 'WAITLIST':
        result = await (deps.senders?.WAITLIST ?? sendWaitlistEmailDirect)(row.payload as unknown as WaitlistEmailJob);
        break;
      case 'PASSWORD_RESET':
        result = await (deps.senders?.PASSWORD_RESET ?? sendPasswordResetEmailDirect)(
          row.payload as unknown as PasswordResetEmailJob,
        );
        break;
      default:
        throw new Error(`Unsupported email kind: ${String(row.kind)}`);
    }

    await client.emailOutbox.update({
      where: { id: row.id },
      data: {
        status: 'SENT',
        sentAt: now,
        deliveredVia: result.deliveredVia,
        messageId: result.messageId ?? null,
        lastError: null,
      },
    });

    logger.info(
      {
        outboxId: row.id,
        kind: row.kind,
        bookingId: row.bookingId,
        attempts: row.attempts,
        deliveredVia: result.deliveredVia,
        status: 'SENT',
      },
      'Email outbox delivered',
    );

    return { skipped: false, status: 'SENT', deliveredVia: result.deliveredVia, messageId: result.messageId };
  } catch (err: any) {
    const errorMsg = String(err?.message || 'Unknown email delivery error').slice(0, 500);
    const isFinal = row.attempts >= row.maxAttempts;
    const nextStatus = isFinal ? 'FAILED' : 'PENDING';
    const nextRetryAt = isFinal ? now : new Date(now.getTime() + getBackoffMs(row.attempts));

    await client.emailOutbox.update({
      where: { id: row.id },
      data: {
        status: nextStatus,
        lastError: errorMsg,
        nextRetryAt,
      },
    });

    logger.warn(
      {
        outboxId: row.id,
        kind: row.kind,
        bookingId: row.bookingId,
        attempts: row.attempts,
        status: nextStatus,
        nextRetryAt: nextRetryAt.toISOString(),
        err: errorMsg,
      },
      isFinal ? 'Email outbox exhausted maxAttempts' : 'Email outbox delivery failed; scheduled retry',
    );

    return { skipped: false, status: nextStatus, error: errorMsg };
  }
}

export function startEmailWorker() {
  const worker = new Worker<{ outboxId: string }>(
    EMAIL_QUEUE,
    async (job: Job<{ outboxId: string }>) => {
      return deliverOutboxRow(job.data.outboxId);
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
