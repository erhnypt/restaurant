import type { FastifyRequest } from 'fastify';
import { AppError } from '../lib/errors';
import type { App } from '../types';

/**
 * Rota `config.rateLimit` değerleri. preHandler'da çalışır ki gövde okunabilsin.
 *   config: { public: true, tenant: false, rateLimit: signupRateLimit }
 */
const limit = (max: number | ((req: FastifyRequest) => number), timeWindow: string, keyGenerator: (req: FastifyRequest) => string) => ({
  max,
  timeWindow,
  hook: 'preHandler' as const,
  keyGenerator,
});

const email = (req: FastifyRequest) => String((req.body as { email?: unknown } | undefined)?.email ?? '').toLowerCase();

/** IP + slug + e-posta için 10/dk. */
export const loginRateLimit = limit(10, '1 minute', (req) => `login:${req.ip}:${req.tenant?.slug ?? 'platform'}:${email(req)}`);
/**
 * Giriş uçlarında `preHandler: loginIpLimit(app)`: e-posta değiştirerek sınırsız deneme (ve argon2 yükü) engellenir.
 * İşletme tek IP arkasında olabileceği için 60/dk.
 */
export function loginIpLimit(app: App) {
  const check = app.createRateLimit({ max: 60, timeWindow: '1 minute', keyGenerator: (req) => `login-ip:${req.ip}` });
  return async (req: FastifyRequest): Promise<void> => {
    const result = await check(req);
    if (!result.isAllowed && result.isExceeded) throw new AppError('RATE_LIMITED');
  };
}
/** IP başına 5/saat (üretimde sabit; bkz. config SIGNUP_LIMIT_PER_HOUR). */
export const signupRateLimit = limit((req) => req.server.config.SIGNUP_LIMIT_PER_HOUR, '1 hour', (req) => `signup:${req.ip}`);
export const passwordRateLimit = limit(10, '1 minute', (req) => `password:${req.ip}:${req.auth?.userId ?? ''}`);
