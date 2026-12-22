import type { FastifyBaseLogger, FastifyInstance, FastifyRequest, RawReplyDefaultExpression, RawRequestDefaultExpression, RawServerDefault } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { Permission, PlanFeature, Role, SubscriptionInput } from '@sofra/shared';
import type { Config } from './config';
import type { EventHub } from './plugins/sse';

/** Modül route dosyalarının aldığı tip: şemalardan req/reply tipleri çıkar. */
export type App = FastifyInstance<
  RawServerDefault,
  RawRequestDefaultExpression,
  RawReplyDefaultExpression,
  FastifyBaseLogger,
  ZodTypeProvider
>;

/** marketing: BASE/www, admin: admin.BASE, api: api.BASE (X-Tenant), tenant: {slug}.BASE */
export type Surface = 'marketing' | 'admin' | 'api' | 'tenant' | 'unknown';

export interface TenantContext {
  id: string;
  slug: string;
  name: string;
  timezone: string;
  subscription: SubscriptionInput;
  planCode: string;
  planName: string;
  features: PlanFeature[];
  maxUsers: number | null;
  maxTables: number | null;
  priceMonthly: number;
}

export interface AuthContext {
  userId: string;
  name: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
  /** users.staff_id */
  staffId: string | null;
  /** refresh token ailesi */
  sessionId: string;
  /** access token bitişi, unix saniye */
  exp: number;
}

export interface PlatformAdminContext {
  id: string;
  email: string;
  name: string;
}

export interface RouteRecord {
  method: string;
  url: string;
  config: RouteRules;
  schema: { body?: unknown; querystring?: unknown };
}

export interface RouteRules {
  /** Kiracı rotası: gereken izin; 'authenticated' = her oturum açmış kullanıcı. */
  permission?: Permission | 'authenticated';
  /** Oturum gerektirmez. */
  public?: boolean;
  /** Platform paneli rotası (yalnızca admin.BASE). public:true ile birlikte = giriş ucu. */
  platform?: boolean;
  /** false: kiracı çözümlemesi gerekmez (yalnızca public rotalar). */
  tenant?: boolean;
  /** Idempotency-Key zorunlu; handler runIdempotent kullanmalı. */
  idempotent?: boolean;
  /** Plan özelliği yoksa 403 FEATURE_NOT_IN_PLAN. */
  feature?: PlanFeature;
}

declare module 'fastify' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface FastifyContextConfig extends RouteRules {}
  interface FastifyInstance {
    config: Config;
    events: EventHub;
    routeRegistry: RouteRecord[];
  }
  interface FastifyRequest {
    surface: Surface;
    tenant: TenantContext | null;
    auth: AuthContext | null;
    platformAdmin: PlatformAdminContext | null;
  }
}

export function requireTenant(req: Pick<FastifyRequest, 'tenant'>): TenantContext {
  if (!req.tenant) throw new Error('Rota kiracı bağlamı olmadan requireTenant çağırdı.');
  return req.tenant;
}

export function requireAuth(req: Pick<FastifyRequest, 'auth'>): AuthContext {
  if (!req.auth) throw new Error('Rota oturum olmadan requireAuth çağırdı.');
  return req.auth;
}
