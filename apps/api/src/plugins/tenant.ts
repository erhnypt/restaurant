import type { FastifyRequest } from 'fastify';
import { SLUG_PATTERN, type PlanFeature } from '@sofra/shared';
import { getPools } from '../db/pools';
import { AppError } from '../lib/errors';
import type { App, Surface, TenantContext } from '../types';

const TTL_MS = 30_000;
const cache = new Map<string, { at: number; value: TenantContext }>();

/** Abonelik/plan/ad değişince çağırın (notify 'subscription' | 'settings' da temizler). Boş = hepsi. */
export function invalidateTenantCache(idOrSlug?: string): void {
  if (!idOrSlug) return cache.clear();
  for (const [slug, entry] of cache) if (slug === idOrSlug || entry.value.id === idOrSlug) cache.delete(slug);
}

interface Row {
  id: string;
  slug: string;
  name: string;
  timezone: string;
  paid_through: Date;
  is_trial: boolean;
  cancel_at_period_end: boolean;
  manual_suspended_at: Date | null;
  plan_code: string;
  plan_name: string;
  features: PlanFeature[];
  max_users: number | null;
  max_tables: number | null;
  price_monthly: number;
}

export async function resolveTenant(slug: string): Promise<TenantContext | null> {
  if (!SLUG_PATTERN.test(slug)) return null;
  const hit = cache.get(slug);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const { rows } = await getPools().app.pool.query<Row>('SELECT * FROM resolve_tenant($1)', [slug]);
  const r = rows[0];
  if (!r) return null;
  const value: TenantContext = {
    id: r.id,
    slug: r.slug,
    name: r.name,
    timezone: r.timezone,
    subscription: {
      paidThrough: r.paid_through,
      isTrial: r.is_trial,
      cancelAtPeriodEnd: r.cancel_at_period_end,
      manualSuspendedAt: r.manual_suspended_at,
    },
    planCode: r.plan_code,
    planName: r.plan_name,
    features: r.features,
    maxUsers: r.max_users,
    maxTables: r.max_tables,
    priceMonthly: r.price_monthly,
  };
  cache.set(slug, { at: Date.now(), value });
  return value;
}

/** Yalnızca Host başlığı kullanılır; X-Forwarded-Host'a güvenilmez. */
export function parseHost(host: string | undefined, baseDomain: string): { surface: Surface; slug: string | null } {
  const name = (host ?? '').toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
  if (name === baseDomain || name === `www.${baseDomain}`) return { surface: 'marketing', slug: null };
  if (name.endsWith(`.${baseDomain}`)) {
    const sub = name.slice(0, -(baseDomain.length + 1));
    if (sub === 'admin') return { surface: 'admin', slug: null };
    if (sub === 'api') return { surface: 'api', slug: null };
    if (!sub.includes('.')) return { surface: 'tenant', slug: sub };
  }
  return { surface: 'unknown', slug: null };
}

const tenantHeader = (req: FastifyRequest): string | null => {
  const v = req.headers['x-tenant'];
  return typeof v === 'string' && v ? v.trim().toLowerCase() : null;
};

export function registerTenantResolution(app: App): void {
  app.decorateRequest('surface', 'unknown');
  app.decorateRequest('tenant', null);
  app.addHook('onRequest', async (req) => {
    const rules = req.routeOptions.config;
    if (!req.routeOptions.url) return;
    const { surface, slug: hostSlug } = parseHost(req.headers.host, app.config.BASE_DOMAIN);
    req.surface = surface;

    if (rules.platform) {
      if (surface !== 'admin') throw new AppError('NOT_FOUND');
      return;
    }
    if (rules.tenant === false) return;

    const header = tenantHeader(req);
    let slug: string;
    if (surface === 'tenant') {
      if (header && header !== hostSlug) throw new AppError('TENANT_MISMATCH');
      slug = hostSlug!;
    } else if (surface === 'api') {
      if (!header) throw new AppError('TENANT_REQUIRED');
      slug = header;
    } else {
      throw new AppError('NOT_FOUND');
    }
    const tenant = await resolveTenant(slug);
    if (!tenant) throw new AppError('TENANT_NOT_FOUND');
    req.tenant = tenant;
  });
}
