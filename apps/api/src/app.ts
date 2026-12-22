import { randomUUID } from 'node:crypto';
import fastifyCookie from '@fastify/cookie';
import fastifyRateLimit from '@fastify/rate-limit';
import fastifySwagger from '@fastify/swagger';
import Fastify from 'fastify';
import {
  jsonSchemaTransform, jsonSchemaTransformObject, serializerCompiler, validatorCompiler,
} from 'fastify-type-provider-zod';
import { z } from 'zod';
import { errorResponse } from '@sofra/shared';
import type { Config } from './config';
import { assertSafeAppRole, initPools } from './db/pools';
import { AppError } from './lib/errors';
import activity from './modules/activity/routes';
import auth from './modules/auth/routes';
import checks from './modules/checks/routes';
import events from './modules/events/routes';
import floor from './modules/floor/routes';
import guests from './modules/guests/routes';
import inventory from './modules/inventory/routes';
import menu from './modules/menu/routes';
import orders from './modules/orders/routes';
import platform from './modules/platform/routes';
import publicRoutes from './modules/public/routes';
import reports from './modules/reports/routes';
import reservations from './modules/reservations/routes';
import settings from './modules/settings/routes';
import staff from './modules/staff/routes';
import subscription from './modules/subscription/routes';
import users from './modules/users/routes';
import waitlist from './modules/waitlist/routes';
import { registerAuth } from './plugins/auth';
import { registerErrorHandling } from './plugins/errors';
import { registerIdempotency } from './plugins/idempotency';
import { registerPermissions, registerRouteRules } from './plugins/permission';
import { EventHub } from './plugins/sse';
import { registerSubscriptionGate } from './plugins/subscriptionGate';
import { API_VERSION, systemRoutes } from './plugins/system';
import { registerTenantResolution } from './plugins/tenant';
import type { App, RouteRules } from './types';

const MODULES = [
  auth, publicRoutes, floor, menu, checks, orders, reservations, guests, waitlist, inventory, staff, reports,
  settings, users, activity, events, subscription, platform,
];

export interface BuildOptions {
  config: Config;
  /** DB'ye hiç bağlanma (openapi üretimi). */
  offline?: boolean;
  logger?: boolean;
  /** Yalnızca testler: /api/v1 altına ek rotalar. */
  extraRoutes?: (app: App) => Promise<void>;
}

// Doğrulama mesajları Türkçe.
z.config(z.locales.tr());

/** OpenAPI: kiracı/idempotency başlıkları, güvenlik ve ortak hata yanıtı eklenir. */
const openapiTransform: typeof jsonSchemaTransform = (input) => {
  const { schema, url } = jsonSchemaTransform(input);
  const rules = ((input as { route?: { config?: RouteRules } }).route?.config ?? {}) as RouteRules;
  const out = { ...(schema as Record<string, unknown>) };
  const headers: Record<string, unknown> = {};
  const required: string[] = [];
  if (!rules.platform && rules.tenant !== false) {
    headers['x-tenant'] = { type: 'string', description: 'İşletme kodu; api.BASE host’unda zorunlu.' };
    headers['x-client'] = { type: 'string', enum: ['web', 'android'] };
  }
  if (rules.idempotent) {
    headers['idempotency-key'] = { type: 'string', format: 'uuid' };
    required.push('idempotency-key');
  }
  if (Object.keys(headers).length) out.headers = { type: 'object', properties: headers, required };
  out.security = rules.public ? [] : rules.platform ? [{ platformCookie: [] }] : [{ bearer: [] }, { cookie: [] }];
  out.response = {
    ...(out.response as Record<string, unknown>),
    default: z.toJSONSchema(errorResponse),
  };
  if (rules.permission) out['x-permission'] = rules.permission;
  return { schema: out as typeof schema, url };
};

/** Kütüphane her kayıtlı şema için kullanılmayan `XInput` bileşeni de üretir; atılır. */
function pruneUnusedInputs<T>(doc: T): T {
  const text = JSON.stringify(doc);
  const schemas = (doc as { components?: { schemas?: Record<string, unknown> } }).components?.schemas ?? {};
  for (const name of Object.keys(schemas)) {
    if (name.endsWith('Input') && !text.includes(`"#/components/schemas/${name}"`)) delete schemas[name];
  }
  return doc;
}

export async function buildApp(opts: BuildOptions): Promise<App> {
  const { config } = opts;
  initPools({ appUrl: config.DATABASE_URL_APP, platformUrl: config.DATABASE_URL_PLATFORM, max: config.DB_POOL_MAX });

  const app = Fastify({
    logger:
      opts.logger === false
        ? false
        : {
            level: config.LOG_LEVEL,
            redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
            serializers: {
              // Sorgu dizesi loglanmaz (telefon, e-posta, token içerebilir).
              req: (r: { method: string; url: string; headers: { host?: string } }) => ({
                method: r.method,
                url: r.url.split('?')[0],
                host: r.headers.host,
              }),
            },
          },
    // Üretimde tek atlama: Caddy.
    trustProxy: config.NODE_ENV === 'production' ? (_address: string, hop: number) => hop === 0 : false,
    genReqId: () => randomUUID(),
    bodyLimit: 256 * 1024,
  }).withTypeProvider() as unknown as App;

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.decorate('config', config);
  app.decorate('events', new EventHub((m) => app.log.warn(m)));
  registerErrorHandling(app);

  await app.register(fastifySwagger, {
    openapi: {
      openapi: '3.1.0',
      info: { title: 'Sofra API', version: API_VERSION },
      components: {
        securitySchemes: {
          bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
          cookie: { type: 'apiKey', in: 'cookie', name: 'sofra_at' },
          platformCookie: { type: 'apiKey', in: 'cookie', name: 'sofra_pat' },
        },
      },
    },
    transform: openapiTransform,
    transformObject: (doc) => pruneUnusedInputs(jsonSchemaTransformObject(doc)),
  });
  await app.register(fastifyCookie);
  await app.register(fastifyRateLimit, {
    global: false,
    errorResponseBuilder: () => new AppError('RATE_LIMITED'),
  });

  // Sıra önemli: kiracı → oturum → izin → abonelik; hepsi gövde doğrulamasından önce.
  registerRouteRules(app);
  app.addHook('onRequest', async (_req, reply) => {
    reply.header('cache-control', 'no-store');
  });
  registerTenantResolution(app);
  registerAuth(app);
  registerPermissions(app);
  registerSubscriptionGate(app);
  registerIdempotency(app);

  app.addHook('onReady', async () => {
    if (opts.offline) return;
    await assertSafeAppRole();
    await app.events.start(config.DATABASE_URL_APP);
  });
  app.addHook('preClose', async () => app.events.closeAll());
  app.addHook('onClose', async () => app.events.stop());

  await app.register(
    async (api) => {
      const scoped = api as unknown as App;
      await scoped.register(systemRoutes);
      for (const routes of MODULES) await scoped.register(routes);
      if (opts.extraRoutes) await scoped.register(opts.extraRoutes);
    },
    { prefix: '/api/v1' },
  );
  return app;
}
