import type { FastifyRequest } from 'fastify';

/**
 * Rota `config.rateLimit` değerleri. preHandler'da çalışır ki gövde okunabilsin.
 *   config: { public: true, tenant: false, rateLimit: signupRateLimit }
 */
const limit = (max: number, timeWindow: string, keyGenerator: (req: FastifyRequest) => string) => ({
  max,
  timeWindow,
  hook: 'preHandler' as const,
  keyGenerator,
});

const email = (req: FastifyRequest) => String((req.body as { email?: unknown } | undefined)?.email ?? '').toLowerCase();

/** IP + slug + e-posta için 10/dk. */
export const loginRateLimit = limit(10, '1 minute', (req) => `login:${req.ip}:${req.tenant?.slug ?? 'platform'}:${email(req)}`);
/** IP başına 5/saat. */
export const signupRateLimit = limit(5, '1 hour', (req) => `signup:${req.ip}`);
export const passwordRateLimit = limit(10, '1 minute', (req) => `password:${req.ip}:${req.auth?.userId ?? ''}`);
