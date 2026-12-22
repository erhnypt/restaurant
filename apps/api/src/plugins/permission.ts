import type { FastifyRequest } from 'fastify';
import { can, type Permission } from '@sofra/shared';
import { AppError } from '../lib/errors';
import type { App, RouteRules } from '../types';

/** Plan §6: bu uçlarda Idempotency-Key zorunlu; rota bildirmezse uygulama açılmaz. */
const MUST_BE_IDEMPOTENT = new Set(
  ['/checks', '/checks/:id/orders', '/checks/:id/payments', '/orders/:id/items', '/reservations', '/waitlist', '/inventory/movements', '/purchase-orders'].map(
    (p) => `/api/v1${p}`,
  ),
);

const PUBLIC_PATHS = /^\/api\/v1\/(public|auth|health|meta)(\/|$)/;
const PUBLIC_PLATFORM = /^\/api\/v1\/platform\/auth\//;
/** Geçici şifreyle açılan oturumun ulaşabildiği yollar. */
const PASSWORD_CHANGE_EXEMPT = /^\/api\/v1\/(auth|me)(\/|$)/;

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
  // Yanlışlıkla herkese açılan uç uygulamayı açtırmaz.
  if (rules.public && !(rules.platform ? PUBLIC_PLATFORM : PUBLIC_PATHS).test(url)) {
    fail('public yalnızca /public/*, /auth/*, /health, /meta ve /platform/auth/* için.');
  }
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

/** Gövdeye/duruma bağlı ek izin; ör. sipariş iptali: `assertPermission(req, 'orders.void')`. */
export function assertPermission(req: Pick<FastifyRequest, 'auth'>, permission: Permission): void {
  if (!req.auth || !can(req.auth.role, permission)) throw new AppError('FORBIDDEN');
}

export function registerPermissions(app: App): void {
  app.addHook('onRequest', async (req) => {
    const { permission } = req.routeOptions.config;
    if (req.auth?.mustChangePassword && !PASSWORD_CHANGE_EXEMPT.test(req.routeOptions.url ?? '')) {
      throw new AppError('PASSWORD_CHANGE_REQUIRED');
    }
    if (!permission || permission === 'authenticated') return;
    assertPermission(req, permission);
  });
}
