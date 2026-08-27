import { Router } from 'express';
import { accountRoutes } from './account.routes';
import { adminRoutes } from './admin.routes';
import { authRoutes } from './auth.routes';
import { merchantRoutes } from './merchant.routes';
import { notificationRoutes } from './notification.routes';
import { qrRoutes } from './qr.routes';
import { transactionRoutes, transferRoutes } from './transfer.routes';

export const apiRoutes = Router();

apiRoutes.get('/health', (_req, res) => {
  res.json({
    success: true,
    data: { status: 'ok', service: 'laobank-simulator-api', time: new Date().toISOString() },
  });
});

apiRoutes.use('/auth', authRoutes);
apiRoutes.use('/accounts', accountRoutes);
apiRoutes.use('/transfers', transferRoutes);
apiRoutes.use('/transactions', transactionRoutes);
apiRoutes.use('/qr', qrRoutes);
apiRoutes.use('/notifications', notificationRoutes);
apiRoutes.use('/merchant', merchantRoutes);
apiRoutes.use('/admin', adminRoutes);
