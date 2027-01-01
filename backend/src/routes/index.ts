import { Router } from 'express';
import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';
import { holdExpiryQueue, emailQueue, settlementQueue } from '../config/queue';
import { env } from '../config/env';
import { authenticate, requireRole } from '../middleware/auth';
import healthRouter from './health.routes';
import authRouter from './auth.routes';
import eventRouter from './event.routes';
import bookingRouter from './booking.routes';
import paymentRouter from './payment.routes';
import organizerRouter from './organizer.routes';
import gateRouter from './gate.routes';
import adminRouter from './admin.routes';

const router = Router();

// BullMQ board at /api/queues
const serverAdapter = new ExpressAdapter();
serverAdapter.setBasePath('/api/queues');
createBullBoard({
  queues: [
    new BullMQAdapter(holdExpiryQueue),
    new BullMQAdapter(emailQueue),
    new BullMQAdapter(settlementQueue),
  ],
  serverAdapter,
});

router.use('/health', healthRouter);
router.use('/auth', authRouter);
router.use('/', eventRouter); // /events, /ticket-types, /e/:slug
router.use('/bookings', bookingRouter);
router.use('/', paymentRouter); // /payments/razorpay/order, /webhooks/razorpay
router.use('/organizer', organizerRouter);
router.use('/admin', adminRouter);
router.use('/gate', gateRouter);
if (env.NODE_ENV === 'production') {
  router.use('/queues', authenticate, requireRole('owner'), serverAdapter.getRouter());
} else {
  router.use('/queues', serverAdapter.getRouter());
}

export default router;
