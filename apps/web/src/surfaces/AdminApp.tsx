import { useState } from 'react';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { NotFound, RouteError } from '../app/RouteError';
import { AuditPage } from '../pages/admin/Audit';
import { InvoicesPage } from '../pages/admin/Invoices';
import { AdminLayout } from '../pages/admin/Layout';
import { AdminLoginPage } from '../pages/admin/Login';
import { OverviewPage } from '../pages/admin/Overview';
import { PlansPage } from '../pages/admin/Plans';
import { TenantDetailPage } from '../pages/admin/TenantDetail';
import { TenantsPage } from '../pages/admin/Tenants';
import type { HostInfo } from '../lib/host';

export default function AdminApp({ host }: { host: HostInfo }) {
  const [router] = useState(() =>
    createBrowserRouter([
      { path: '/giris', element: <AdminLoginPage />, errorElement: <RouteError /> },
      {
        element: <AdminLayout host={host} />,
        errorElement: <RouteError />,
        children: [
          { path: '/', element: <OverviewPage /> },
          { path: '/isletmeler', element: <TenantsPage host={host} /> },
          { path: '/isletmeler/:id', element: <TenantDetailPage host={host} /> },
          { path: '/faturalar', element: <InvoicesPage /> },
          { path: '/planlar', element: <PlansPage /> },
          { path: '/denetim', element: <AuditPage /> },
          { path: '*', element: <NotFound /> },
        ],
      },
    ]),
  );
  return <RouterProvider router={router} />;
}
