import { can } from '@sofra/shared';
import { AppError } from '../lib/errors';
import type { App, RouteRules } from '../types';

/** Plan §6: bu uçlarda Idempotency-Key zorunlu; rota bildirmezse uygulama açılmaz. */
const MUST_BE_IDEMPOTENT = new Set(
  ['/checks', '/checks/:id/orders', '/checks/:id/payments', '/reservations', '/waitlist', '/inventory/movements', '/purchase-orders'].map(
    (p) => `/api/v1${p}`,
  ),
);

function checkRoute(method: string, url: string, rules: RouteRules, schema: Record<string, unknown> | undefined): void {
  const fail = (why: string): never => {
    throw new Error(`Rota kuralı ihlali ${method} ${url}: ${why}`);
  };
  if (rules.platform !== url.startsWith('/api/v1/platform/') && (rules.platform || url.startsWith('/api/v1/platform/'))) {
    fail('/api/v1/platform/* rotaları platform:true olmalı (ve tersi).');
  }
  if (rules.platform) {
    if (rules.permission) fail('platform rotasında permission olmaz.');
  } else if (!rules.permission === !rules.public) {
    fail('tam olarak biri gerekli: config.permission veya config.public');
  }
  if (rules.tenant === false && !rules.public) fail('tenant:false yalnızca public rotada.');
  if (method === 'POST' && MUST_BE_IDEMPOTENT.has(url) && !rules.idempotent) fail('config.idempotent zorunlu.');
  if (!schema?.operationId || !schema.tags || !schema.response) fail('schema.operationId, tags ve response zorunlu.');
}

export function registerRouteRules(app: App): void {
  app.decorate('routeRegistry', []);
  app.addHook('onRoute', (route) => {
    for (const method of [route.method].flat()) {
      if (method === 'HEAD' || method === 'OPTIONS') continue;
      const rules: RouteRules = route.config ?? {};
      checkRoute(method, route.url, rules, route.schema as Record<string, unknown> | undefined);
      app.routeRegistry.push({ method, url: route.url, config: rules, schema: route.schema ?? {} });
    }
  });
}

export function registerPermissions(app: App): void {
  app.addHook('onRequest', async (req) => {
    const { permission } = req.routeOptions.config;
    if (!permission || permission === 'authenticated') return;
    if (!req.auth || !can(req.auth.role, permission)) throw new AppError('FORBIDDEN');
  });
}
