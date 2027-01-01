import { Router, Request, Response, NextFunction } from 'express';
import { EmailStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';

const router = Router();

router.use(authenticate, requireRole('owner'));

// GET /api/admin/email-outbox?status=&bookingId=
// Never returns payload or QR token.
router.get('/email-outbox', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const statusRaw = String(req.query.status || '').trim().toUpperCase();
    const bookingId = String(req.query.bookingId || '').trim();

    const validStatuses: EmailStatus[] = ['PENDING', 'SENDING', 'SENT', 'FAILED'];
    const status = validStatuses.includes(statusRaw as EmailStatus)
      ? (statusRaw as EmailStatus)
      : undefined;

    const rows = await prisma.emailOutbox.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(bookingId ? { bookingId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        kind: true,
        status: true,
        to: true,
        bookingId: true,
        attempts: true,
        maxAttempts: true,
        nextRetryAt: true,
        lastError: true,
        deliveredVia: true,
        messageId: true,
        sentAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    res.json({ rows });
  } catch (err) {
    next(err);
  }
});

export default router;
