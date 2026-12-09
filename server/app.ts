import path from 'node:path';
import fs from 'node:fs';
import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import { getDb } from './db.ts';
import { seedDatabase } from './seed.ts';

import authRoutes from './routes/auth.ts';
import userRoutes from './routes/users.ts';
import restaurantRoutes from './routes/restaurants.ts';
import menuRoutes from './routes/menu.ts';
import categoryRoutes from './routes/categories.ts';
import cartRoutes from './routes/cart.ts';
import orderRoutes from './routes/orders.ts';
import paymentRoutes from './routes/payments.ts';
import reviewRoutes from './routes/reviews.ts';
import couponRoutes from './routes/coupons.ts';
import adminRoutes from './routes/admin.ts';
import uploadRoutes from './routes/uploads.ts';

export function createApp() {
  const db = getDb();
  seedDatabase(db);

  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      frameguard: false,
      crossOriginEmbedderPolicy: false,
    })
  );

  const configuredOrigins = (process.env.ALLOWED_ORIGIN || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
    configuredOrigins.push(process.env.APP_URL);
  }

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        try {
          const parsed = new URL(origin);
          if (
            parsed.hostname === 'localhost' ||
            parsed.hostname === '127.0.0.1' ||
            parsed.hostname.endsWith('.run.app') ||
            configuredOrigins.includes(origin)
          ) {
            callback(null, true);
            return;
          }
        } catch {
          // fall through
        }
        callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    })
  );

  const isTest = process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST);

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: isTest ? 500 : 80,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Too many authentication requests, please try again later.' },
  });

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: isTest ? 2000 : 600,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use(
    express.json({
      limit: '4mb',
      verify(req, _res, buf) {
        (req as Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  const uploadsDir = path.resolve(process.cwd(), 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  app.use('/uploads', express.static(uploadsDir));

  app.use('/api', apiLimiter);
  app.use('/api/auth', authLimiter);

  app.get('/api/health', (_req: Request, res: Response) => {
    try {
      const check = db.prepare('SELECT 1 as ok').get() as { ok: number };
      res.json({
        success: true,
        status: check.ok === 1 ? 'healthy' : 'degraded',
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(503).json({ success: false, status: 'unhealthy' });
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/restaurants', restaurantRoutes);
  app.use('/api/menu', menuRoutes);
  app.use('/api/categories', categoryRoutes);
  app.use('/api/cart', cartRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api/reviews', reviewRoutes);
  app.use('/api/coupons', couponRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/uploads', uploadRoutes);

  app.use('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ success: false, message: 'API endpoint not found' });
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.message === 'Origin not allowed by CORS' ? 403 : 500;
    res.status(status).json({
      success: false,
      message: status === 403 ? 'CORS origin blocked' : 'Internal server error',
    });
  });

  return app;
}
