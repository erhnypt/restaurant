import { useState } from 'react';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { NotFound, RouteError } from '../app/RouteError';
import type { HostInfo } from '../lib/host';
import { HomePage } from '../pages/marketing/Home';
import { MarketingLayout } from '../pages/marketing/Layout';
import { LegalPage } from '../pages/marketing/Legal';
import { PricingPage } from '../pages/marketing/Pricing';
import { FindTenantPage } from '../pages/marketing/FindTenant';
import { SignupPage } from '../pages/marketing/Signup';

export default function MarketingApp({ host }: { host: HostInfo }) {
  const [router] = useState(() =>
    createBrowserRouter([
      {
        element: <MarketingLayout />,
        errorElement: <RouteError />,
        children: [
          { path: '/', element: <HomePage host={host} /> },
          { path: '/fiyatlar', element: <PricingPage host={host} /> },
          { path: '/kayit', element: <SignupPage host={host} /> },
          { path: '/giris', element: <FindTenantPage host={host} /> },
          { path: '/kvkk', element: <LegalPage doc="kvkk" /> },
          { path: '/kosullar', element: <LegalPage doc="terms" /> },
          { path: '*', element: <NotFound /> },
        ],
      },
    ]),
  );
  return <RouterProvider router={router} />;
}
