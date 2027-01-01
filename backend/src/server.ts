import app from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { prisma } from './lib/prisma';
import { redis } from './config/redis';
import { startHoldExpiryWorker } from './workers/holdExpiry';
import { startEmailWorker } from './workers/email';
import { startSettlementWorker } from './workers/settlement';
import { startOutboxSweeper } from './services/emailOutbox';

function logRegisteredRoutes() {
  const routes: Array<{ method: string; path: string }> = [];

  function extract(stack: any[], prefix = '') {
    for (const layer of stack) {
      if (layer.route) {
        const methods = Object.keys(layer.route.methods)
          .filter((m) => layer.route.methods[m])
          .map((m) => m.toUpperCase());
        routes.push({ method: methods.join(','), path: `${prefix}${layer.route.path}` });
      } else if (layer.name === 'router' && layer.handle?.stack) {
        const raw = layer.regexp?.source || '';
        const match = raw
          .replace('^\\/', '/')
          .replace('\\/?(?=\\/|$)', '')
          .replace(/\\\//g, '/');
        const nextPrefix = match === '^/?(?=\\/|$)' ? prefix : `${prefix}${match}`;
        extract(layer.handle.stack, nextPrefix);
      }
    }
  }

  if (app._router?.stack) {
    extract(app._router.stack);
  }
  logger.info({ routeCount: routes.length, routes }, 'Registered API routes');
}

const inProcessWorkers: Array<{ close: () => Promise<void> }> = [];

const server = app.listen(env.PORT, async () => {
  logRegisteredRoutes();
  logger.info(`🚀 Tixlo API running on http://localhost:${env.PORT}`);
  // Always run the Redis-independent PostgreSQL email outbox sweeper
  inProcessWorkers.push(startOutboxSweeper());
  if (env.RUN_WORKERS_IN_PROCESS === 'true') {
    try {
      await redis.ping();
      inProcessWorkers.push(startHoldExpiryWorker(), startEmailWorker(), await startSettlementWorker());
      logger.info('In-process BullMQ workers started (cost-effective single-container mode)');
    } catch (err: any) {
      logger.warn(
        { err: err?.message },
        'Skipping BullMQ workers because Redis is unavailable or over quota; API stays online',
      );
    }
  }
});

async function shutdown(signal: string) {
  logger.info({ signal }, 'Shutting down API gracefully...');
  server.close(async () => {
    await Promise.allSettled(inProcessWorkers.map((w) => w.close()));
    await Promise.allSettled([prisma.$disconnect(), redis.quit()]);
    logger.info('Shutdown complete');
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
