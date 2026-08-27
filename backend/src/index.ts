import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { corsOrigins, env } from './config/env';
import { db } from './config/supabase';
import { apiRoutes } from './routes';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { globalLimiter } from './middleware/rateLimit';
import { logger } from './utils/logger';

const app = express();

app.set('trust proxy', 1);
app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      // Same-origin / curl requests have no Origin header.
      if (!origin || corsOrigins.includes(origin)) return callback(null, true);
      return callback(new Error(`Origin ${origin} is not allowed by CORS`));
    },
    credentials: true,
    exposedHeaders: ['x-ratelimit-limit', 'x-ratelimit-remaining'],
  }),
);
app.use(express.json({ limit: '256kb' }));
app.use(globalLimiter);

app.use((req, _res, next) => {
  const start = Date.now();
  _res.on('finish', () => {
    logger.info(`${req.method} ${req.originalUrl} ${_res.statusCode} ${Date.now() - start}ms`);
  });
  next();
});

app.get('/', (_req, res) => {
  res.json({
    success: true,
    data: {
      service: 'LaoBank Simulator API',
      notice: 'Mock banking system. All balances are virtual test money.',
      docs: '/api/health',
    },
  });
});

app.use('/api', apiRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

/** Sweeps expired merchant QRs so their status is accurate without a UI hit. */
function startExpirySweeper() {
  const tick = async () => {
    const { data, error } = await db.rpc('expire_payment_requests');
    if (error) logger.warn('expiry sweep failed', error.message);
    else if (typeof data === 'number' && data > 0) logger.info(`expired ${data} payment request(s)`);
  };

  void tick();
  const timer = setInterval(() => void tick(), 60_000);
  timer.unref();
}

const server = app.listen(env.PORT, () => {
  logger.info(`LaoBank Simulator API listening on http://localhost:${env.PORT}`);
  logger.info(`CORS origins: ${corsOrigins.join(', ')}`);
  startExpirySweeper();
});

const shutdown = (signal: string) => {
  logger.info(`${signal} received, shutting down`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
