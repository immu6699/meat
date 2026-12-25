import React, { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { adminApi, clearAdminToken, getAdminToken } from './lib/api';
import { DashboardPage } from './pages/DashboardPage';
import { FestivalsPage } from './pages/FestivalsPage';
import { InventoryPage } from './pages/InventoryPage';
import { LoginPage } from './pages/LoginPage';
import { DeliveriesPage, PreparationPage } from './pages/OperationsPage';
import { OrdersPage } from './pages/OrdersPage';
import { ProductsPage } from './pages/ProductsPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsAuditPage } from './pages/SettingsAuditPage';

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const token = getAdminToken();
    if (!token) {
      setChecking(false);
      return;
    }
    adminApi<any>('/auth/me')
      .then((me) => {
        if (['ADMIN', 'SUPER_ADMIN', 'STAFF_PREP', 'STAFF_DELIVERY'].includes(me.role)) {
          setUser(me);
        } else {
          clearAdminToken();
        }
      })
      .catch(() => clearAdminToken())
      .finally(() => setChecking(false));
  }, []);

  if (checking) {
    return <div className="flex min-h-screen items-center justify-center bg-surface text-sm text-stone-500">Loading operations console...</div>;
  }

  if (!user) {
    return <LoginPage onSuccess={setUser} />;
  }

  return (
    <BrowserRouter>
      <Layout
        user={user}
        onLogout={() => {
          clearAdminToken();
          setUser(null);
        }}
      >
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/festivals" element={<FestivalsPage />} />
          <Route path="/products" element={<ProductsPage />} />
          <Route path="/inventory" element={<InventoryPage />} />
          <Route path="/preparation" element={<PreparationPage />} />
          <Route path="/deliveries" element={<DeliveriesPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/settings" element={<SettingsAuditPage />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
