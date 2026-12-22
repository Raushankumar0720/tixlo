import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { redis } from '../config/redis';
import { enqueuePasswordResetEmail } from '../config/queue';
import { validate } from '../middleware/validate';
import { authenticate, requireRole } from '../middleware/auth';
import { authLimiter } from '../middleware/rateLimiter';
import { AppError } from '../middleware/errorHandler';
import { logAudit } from '../services/auditService';

const router = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(6).max(100),
  organizationName: z.string().trim().min(2).max(120),
  accountType: z.enum(['activity_fund', 'society', 'vendor_route']).default('activity_fund'),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
});

const resetPasswordSchema = z.object({
  token: z.string().min(16),
  password: z.string().min(6).max(100),
});

const createVolunteerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(6).max(100),
});

function signToken(payload: { userId: string; role: 'owner' | 'volunteer'; orgId: string | null }) {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

router.post('/register', authLimiter, validate(registerSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, email, password, organizationName, accountType } = req.body;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new AppError(409, 'Email is already registered');
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const { org, user } = await prisma.$transaction(async (tx) => {
      const createdOrg = await tx.organization.create({
        data: {
          name: organizationName,
          accountType,
          kycStatus: 'pending',
        },
      });

      const createdUser = await tx.user.create({
        data: {
          name,
          email,
          passwordHash,
          role: 'owner',
          orgId: createdOrg.id,
        },
      });

      return { org: createdOrg, user: createdUser };
    });

    await logAudit({
      actor: user.id,
      action: 'user.registered',
      entity: 'Organization',
      entityId: org.id,
      metadata: { accountType },
    });

    const token = signToken({ userId: user.id, role: 'owner', orgId: org.id });
    res.status(201).json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        orgId: user.orgId,
        orgName: org.name,
      },
      organization: org,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', authLimiter, validate(loginSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = req.body;
    const user = await prisma.user.findUnique({
      where: { email },
      include: { org: true },
    });

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new AppError(401, 'Invalid email or password');
    }

    const role = user.role === 'volunteer' ? 'volunteer' : 'owner';
    const token = signToken({ userId: user.id, role, orgId: user.orgId });

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        orgId: user.orgId,
        orgName: user.org?.name ?? null,
      },
      organization: user.org,
    });
  } catch (err) {
    next(err);
  }
});

// Self-serve password reset using hashed 1-hour Redis tokens (zero DB migration required)
router.post(
  '/forgot-password',
  authLimiter,
  validate(forgotPasswordSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email } = req.body as z.infer<typeof forgotPasswordSchema>;
      const user = await prisma.user.findUnique({ where: { email } });

      if (user) {
        const rawToken = crypto.randomBytes(32).toString('hex');
        const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
        await redis.set(`pwdreset:${tokenHash}`, user.id, 'EX', 3600);

        const primaryOrigin = env.FRONTEND_URL.split(',').map((o) => o.trim()).filter(Boolean)[0] || 'http://localhost:5173';
        const resetUrl = `${primaryOrigin}/auth?reset=${encodeURIComponent(rawToken)}`;

        await enqueuePasswordResetEmail({
          to: user.email,
          name: user.name,
          resetUrl,
        });
      }

      // Always return the same neutral response to prevent account enumeration
      res.json({
        message: 'If an account exists with that email, a password reset link has been sent (valid for 1 hour).',
      });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/reset-password',
  authLimiter,
  validate(resetPasswordSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { token, password } = req.body as z.infer<typeof resetPasswordSchema>;
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      const key = `pwdreset:${tokenHash}`;
      const userId = await redis.get(key);

      if (!userId) {
        throw new AppError(400, 'Reset link is invalid or has expired. Please request a new one.');
      }

      const existing = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, passwordHash: true },
      });
      if (!existing) {
        throw new AppError(404, 'Account not found.');
      }
      if (await bcrypt.compare(password, existing.passwordHash)) {
        throw new AppError(400, 'New password must be different from your current password.');
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const user = await prisma.user.update({
        where: { id: userId },
        data: { passwordHash },
        select: { id: true, email: true, orgId: true },
      });

      await Promise.allSettled([redis.del(key), redis.del(`auth:user:${userId}`)]);
      await logAudit({
        orgId: user.orgId,
        actor: user.id,
        action: 'auth.password_reset',
        entity: 'User',
        entityId: user.id,
        metadata: { email: user.email },
      });

      res.json({ message: 'Password updated successfully. You can now sign in.' });
    } catch (err) {
      next(err);
    }
  },
);

router.get('/me', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        orgId: true,
        org: true,
      },
    });
    if (!user) throw new AppError(404, 'User not found');
    res.json({
      user: {
        ...user,
        orgName: user.org?.name ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Display name must be at least 2 characters').max(80).optional(),
  organizationName: z.string().trim().min(2, 'Organisation name must be at least 2 characters').max(120).optional(),
});

router.patch(
  '/me',
  authenticate,
  validate(updateProfileSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { name, organizationName } = req.body as z.infer<typeof updateProfileSchema>;
      if (name === undefined && organizationName === undefined) {
        throw new AppError(400, 'Provide a display name or organisation name to update');
      }

      const user = await prisma.user.update({
        where: { id: req.userId },
        data: {
          ...(name !== undefined ? { name } : {}),
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          orgId: true,
          org: { select: { id: true, name: true, accountType: true } },
        },
      });

      let org = user.org;
      if (organizationName !== undefined && user.role === 'owner' && user.orgId) {
        org = await prisma.organization.update({
          where: { id: user.orgId },
          data: { name: organizationName },
          select: { id: true, name: true, accountType: true },
        });
      }

      try {
        await redis.del(`auth:user:${req.userId}`);
      } catch {
        // Non-fatal
      }

      await logAudit({
        orgId: user.orgId,
        actor: req.userId!,
        action: 'user.profile_updated',
        entity: 'User',
        entityId: user.id,
        metadata: { name, organizationName },
      });

      res.json({
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          orgId: user.orgId,
          orgName: org?.name ?? null,
        },
        organization: org,
      });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/volunteers',
  authenticate,
  requireRole('owner'),
  validate(createVolunteerSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.orgId) throw new AppError(400, 'Organizer account required');
      const { name, email, password } = req.body;

      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) throw new AppError(409, 'Email is already registered');

      const passwordHash = await bcrypt.hash(password, 10);
      const volunteer = await prisma.user.create({
        data: {
          name,
          email,
          passwordHash,
          role: 'volunteer',
          orgId: req.orgId,
        },
        select: { id: true, name: true, email: true, role: true, orgId: true },
      });

      await logAudit({
        actor: req.userId!,
        action: 'volunteer.created',
        entity: 'User',
        entityId: volunteer.id,
      });

      res.status(201).json({ volunteer });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  '/volunteers',
  authenticate,
  requireRole('owner'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.orgId) throw new AppError(400, 'Organizer account required');
      const volunteers = await prisma.user.findMany({
        where: { orgId: req.orgId, role: 'volunteer' },
        select: { id: true, name: true, email: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      });

      const stats = volunteers.length
        ? await prisma.checkin.groupBy({
            by: ['scannedBy', 'syncStatus'],
            where: { scannedBy: { in: volunteers.map((v) => v.id) } },
            _count: { id: true },
            _max: { scannedAt: true },
          })
        : [];

      const enriched = volunteers.map((v) => {
        const rows = stats.filter((s) => s.scannedBy === v.id);
        const admittedCount = rows
          .filter((r) => r.syncStatus === 'synced')
          .reduce((sum, r) => sum + r._count.id, 0);
        const conflictCount = rows
          .filter((r) => r.syncStatus === 'conflict')
          .reduce((sum, r) => sum + r._count.id, 0);
        const lastScanAt = rows.reduce<Date | null>((latest, r) => {
          const d = r._max.scannedAt;
          if (!d) return latest;
          return !latest || d > latest ? d : latest;
        }, null);

        return {
          ...v,
          admittedCount,
          conflictCount,
          lastScanAt,
        };
      });

      res.json({ volunteers: enriched });
    } catch (err) {
      next(err);
    }
  },
);

router.delete(
  '/volunteers/:volunteerId',
  authenticate,
  requireRole('owner'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.orgId) throw new AppError(400, 'Organizer account required');
      const vol = await prisma.user.findUnique({ where: { id: req.params.volunteerId } });
      if (!vol || vol.orgId !== req.orgId || vol.role !== 'volunteer') {
        throw new AppError(404, 'Volunteer not found');
      }
      await prisma.user.delete({ where: { id: vol.id } });
      await logAudit({
        orgId: req.orgId,
        actor: req.userId!,
        action: 'volunteer.deleted',
        entity: 'User',
        entityId: vol.id,
      });
      res.json({ deleted: true, id: vol.id });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
