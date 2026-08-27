import { Route, Routes } from 'react-router-dom';
import { AppShell } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import { ProtectedRoute, PublicOnlyRoute } from './ProtectedRoute';

import { LandingPage } from '../pages/LandingPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { LoginPage } from '../pages/auth/LoginPage';
import { RegisterPage } from '../pages/auth/RegisterPage';

import { DashboardPage } from '../pages/user/DashboardPage';
import { AccountsPage } from '../pages/user/AccountsPage';
import { TransferPage } from '../pages/user/TransferPage';
import { ScanPage } from '../pages/user/ScanPage';
import { QrGeneratePage } from '../pages/user/QrGeneratePage';
import { TransactionsPage } from '../pages/user/TransactionsPage';
import { TransactionDetailPage } from '../pages/user/TransactionDetailPage';
import { NotificationsPage } from '../pages/user/NotificationsPage';
import { SettingsPage } from '../pages/user/SettingsPage';

import { MerchantDashboardPage } from '../pages/merchant/MerchantDashboardPage';
import { MerchantRegisterPage } from '../pages/merchant/MerchantRegisterPage';
import { PaymentCreatePage } from '../pages/merchant/PaymentCreatePage';
import { PaymentsPage } from '../pages/merchant/PaymentsPage';
import { PaymentDetailPage } from '../pages/merchant/PaymentDetailPage';
import { MerchantWebhooksPage } from '../pages/merchant/MerchantWebhooksPage';
import { MerchantSettingsPage } from '../pages/merchant/MerchantSettingsPage';

import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage';
import { AdminUsersPage } from '../pages/admin/AdminUsersPage';
import { AdminAccountsPage } from '../pages/admin/AdminAccountsPage';
import { AdminTransactionsPage } from '../pages/admin/AdminTransactionsPage';
import { AdminMerchantsPage } from '../pages/admin/AdminMerchantsPage';
import { AdminPaymentsPage } from '../pages/admin/AdminPaymentsPage';
import { AdminWebhooksPage } from '../pages/admin/AdminWebhooksPage';
import { AdminAuditPage } from '../pages/admin/AdminAuditPage';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />

      <Route element={<PublicOnlyRoute />}>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/accounts" element={<AccountsPage />} />
          <Route path="/transfer" element={<TransferPage />} />
          <Route path="/scan" element={<ScanPage />} />
          <Route path="/qr/generate" element={<QrGeneratePage />} />
          <Route path="/transactions" element={<TransactionsPage />} />
          <Route path="/transactions/:id" element={<TransactionDetailPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/settings" element={<SettingsPage />} />

          {/* Any signed-in user may apply to become a merchant. */}
          <Route path="/merchant/register" element={<MerchantRegisterPage />} />

          <Route element={<ProtectedRoute roles={['MERCHANT', 'ADMIN']} />}>
            <Route path="/merchant/dashboard" element={<MerchantDashboardPage />} />
            <Route path="/merchant/payment/create" element={<PaymentCreatePage />} />
            <Route path="/merchant/payments" element={<PaymentsPage />} />
            <Route path="/merchant/payments/:id" element={<PaymentDetailPage />} />
            <Route path="/merchant/webhooks" element={<MerchantWebhooksPage />} />
            <Route path="/merchant/settings" element={<MerchantSettingsPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={['ADMIN']} />}>
            <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
            <Route path="/admin/users" element={<AdminUsersPage />} />
            <Route path="/admin/accounts" element={<AdminAccountsPage />} />
            <Route path="/admin/transactions" element={<AdminTransactionsPage />} />
            <Route path="/admin/merchants" element={<AdminMerchantsPage />} />
            <Route path="/admin/payments" element={<AdminPaymentsPage />} />
            <Route path="/admin/webhooks" element={<AdminWebhooksPage />} />
            <Route path="/admin/audit-logs" element={<AdminAuditPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
