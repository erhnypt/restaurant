import { and, eq, gt, isNull } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import { v7 as uuidv7 } from 'uuid';
import { platformAdmins, platformSessions, refreshTokens, users } from '../db/schema';
import { withPlatform } from '../db/withPlatform';
import { withTenant } from '../db/withTenant';
import { ACCESS_COOKIE, PLATFORM_COOKIE, PLATFORM_SESSION_TTL_SEC, REFRESH_COOKIE } from '../lib/cookies';
import { AppError } from '../lib/errors';
import { randomToken, sha256, verifyAccessToken } from '../lib/tokens';
import type { App, AuthContext, PlatformAdminContext } from '../types';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function bearerToken(req: FastifyRequest): string | null {
  const h = req.headers.authorization;
  return h?.startsWith('Bearer ') ? h.slice(7).trim() : null;
}

/** CSRF: alt alan adları "same-site" sayıldığı için Origin = istek host'u olmalı. */
export function assertSameOrigin(req: FastifyRequest): void {
  const origin = req.headers.origin;
  if (origin) {
    try {
      const url = new URL(origin);
      const schemeOk = req.server.config.NODE_ENV !== 'production' || url.protocol === `${req.server.config.PUBLIC_SCHEME}:`;
      if (schemeOk && url.host === req.headers.host?.toLowerCase()) return;
    } catch {
      /* geçersiz Origin */
    }
  }
  throw new AppError('ORIGIN_MISMATCH');
}

async function authenticateTenant(req: FastifyRequest): Promise<AuthContext> {
  const token = bearerToken(req) ?? req.cookies[ACCESS_COOKIE];
  if (!token || !req.tenant) throw new AppError('UNAUTHENTICATED');
  const claims = await verifyAccessToken(req.server.config.JWT_SECRET, token);
  if (!claims || claims.tenantId !== req.tenant.id) throw new AppError('UNAUTHENTICATED');

  // Rol token'dan değil her istekte DB'den okunur; iptal edilen oturum anında düşer.
  const user = await withTenant(req.tenant.id, claims.userId, async (tx) => {
    const [row] = await tx
      .select({
        name: users.name,
        email: users.email,
        role: users.role,
        isActive: users.isActive,
        mustChangePassword: users.mustChangePassword,
        staffId: users.staffId,
      })
      .from(users)
      .innerJoin(
        refreshTokens,
        and(eq(refreshTokens.userId, users.id), eq(refreshTokens.familyId, claims.sessionId), isNull(refreshTokens.revokedAt)),
      )
      .where(eq(users.id, claims.userId))
      .limit(1);
    return row;
  });
  if (!user || !user.isActive) throw new AppError('UNAUTHENTICATED');
  return {
    userId: claims.userId,
    name: user.name,
    email: user.email,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
    staffId: user.staffId,
    sessionId: claims.sessionId,
    exp: claims.exp,
  };
}

/** Platform paneli: opak oturum, 12 saat. Dönen token'ı `setPlatformCookie` ile yazın. */
export async function createPlatformSession(adminId: string): Promise<string> {
  const token = randomToken();
  await withPlatform((tx) =>
    tx.insert(platformSessions).values({
      id: uuidv7(),
      adminId,
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + PLATFORM_SESSION_TTL_SEC * 1000),
    }),
  );
  return token;
}

export async function destroyPlatformSession(req: FastifyRequest): Promise<void> {
  const token = req.cookies[PLATFORM_COOKIE];
  if (!token) return;
  await withPlatform((tx) => tx.delete(platformSessions).where(eq(platformSessions.tokenHash, sha256(token))));
}

async function authenticatePlatform(req: FastifyRequest): Promise<PlatformAdminContext> {
  const token = req.cookies[PLATFORM_COOKIE];
  if (!token) throw new AppError('UNAUTHENTICATED');
  const [admin] = await withPlatform((tx) =>
    tx
      .select({ id: platformAdmins.id, email: platformAdmins.email, name: platformAdmins.name })
      .from(platformSessions)
      .innerJoin(platformAdmins, eq(platformAdmins.id, platformSessions.adminId))
      .where(
        and(
          eq(platformSessions.tokenHash, sha256(token)),
          gt(platformSessions.expiresAt, new Date()),
          eq(platformAdmins.isActive, true),
        ),
      )
      .limit(1),
  );
  if (!admin) throw new AppError('UNAUTHENTICATED');
  return admin;
}

export function registerAuth(app: App): void {
  app.decorateRequest('auth', null);
  app.decorateRequest('platformAdmin', null);
  app.addHook('onRequest', async (req) => {
    if (!req.routeOptions.url) return;
    const hasCookie = [ACCESS_COOKIE, REFRESH_COOKIE, PLATFORM_COOKIE].some((c) => req.cookies[c] !== undefined);
    const rules = req.routeOptions.config;
    // Platform oturumu yalnızca çerezledir: Bearer başlığı orada Origin denetimini atlatamaz.
    if (!SAFE_METHODS.has(req.method) && hasCookie && (rules.platform || !bearerToken(req))) assertSameOrigin(req);

    if (rules.public) return;
    if (rules.platform) req.platformAdmin = await authenticatePlatform(req);
    else req.auth = await authenticateTenant(req);
  });
}
