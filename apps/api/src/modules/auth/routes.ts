import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  changePasswordBody, loginBody, logoutBody, meResponse, okResponse, permissionsFor, refreshBody, resetPasswordBody,
  sessionResponse, type ClientKind,
} from '@sofra/shared';
import { eq } from 'drizzle-orm';
import { tenantSettings } from '../../db/schema';
import { withTenant } from '../../db/withTenant';
import { clearSessionCookies, REFRESH_COOKIE, setSessionCookies } from '../../lib/cookies';
import { AppError } from '../../lib/errors';
import { subscriptionSummary } from '../../lib/subscriptionSummary';
import { ACCESS_TTL_SEC, signAccessToken, verifyAccessToken } from '../../lib/tokens';
import { assertSameOrigin, bearerToken } from '../../plugins/auth';
import { loginIpLimit, loginRateLimit, passwordRateLimit } from '../../plugins/rateLimit';
import { requireAuth, requireTenant, type App } from '../../types';
import * as service from './service';

const clientOf = (req: FastifyRequest): ClientKind => (req.headers['x-client'] === 'android' ? 'android' : 'web');

const ACCOUNT_SETTINGS_DEFAULTS = {
  address: null, phone: null, email: null, taxOffice: null, taxNo: null, dayStartHour: 5, ticketTargetMin: 15,
  tableTurnMin: 90, coversGoal: 100, defaultReservationMin: 120, defaultVatBp: 1000, openingHours: {},
  loyaltyPointsPer100: 5, loyaltyPointValue: 100,
  notificationPrefs: {},
};

export default async function routes(app: App): Promise<void> {
  async function respond(reply: FastifyReply, tenantId: string, s: service.IssuedSession, mode: 'cookie' | 'body') {
    const accessToken = await signAccessToken(app.config.JWT_SECRET, {
      userId: s.userId,
      tenantId,
      sessionId: s.familyId,
    });
    const base = { user: s.user, expiresIn: ACCESS_TTL_SEC };
    if (mode === 'body') return { ...base, accessToken, refreshToken: s.refreshToken };
    setSessionCookies(reply, app.config, accessToken, s.refreshToken);
    return base;
  }

  /** Çerez öncelikli: çerezle gelen token asla gövdede geri dönmez. */
  function presented(req: FastifyRequest, body: { refreshToken?: string } | null | undefined) {
    const cookie = req.cookies[REFRESH_COOKIE];
    if (cookie) {
      assertSameOrigin(req);
      return { token: cookie, mode: 'cookie' as const };
    }
    return { token: body?.refreshToken, mode: 'body' as const };
  }

  app.post(
    '/auth/login',
    {
      config: { public: true, rateLimit: loginRateLimit },
      preHandler: loginIpLimit(app),
      schema: { operationId: 'login', tags: ['auth'], body: loginBody, response: { 200: sessionResponse } },
    },
    async (req, reply) => {
      const tenantId = requireTenant(req).id;
      const client = clientOf(req);
      const session = await service.login(tenantId, { ...req.body, client });
      return respond(reply, tenantId, session, client === 'android' ? 'body' : 'cookie');
    },
  );

  app.post(
    '/auth/refresh',
    {
      config: { public: true },
      schema: { operationId: 'refreshSession', tags: ['auth'], body: refreshBody, response: { 200: sessionResponse } },
    },
    async (req, reply) => {
      const tenantId = requireTenant(req).id;
      const { token, mode } = presented(req, req.body);
      if (!token) throw new AppError('INVALID_REFRESH_TOKEN');
      try {
        return await respond(reply, tenantId, await service.refresh(tenantId, token), mode);
      } catch (err) {
        if (mode === 'cookie') clearSessionCookies(reply, app.config);
        throw err;
      }
    },
  );

  app.post(
    '/auth/logout',
    {
      config: { public: true },
      schema: { operationId: 'logout', tags: ['auth'], body: logoutBody, response: { 200: okResponse } },
    },
    async (req, reply) => {
      const tenantId = requireTenant(req).id;
      const { token } = presented(req, req.body);
      const bearer = bearerToken(req);
      const claims = bearer ? await verifyAccessToken(app.config.JWT_SECRET, bearer) : null;
      await service.logout(tenantId, {
        token,
        familyId: claims && claims.tenantId === tenantId ? claims.sessionId : undefined,
      });
      clearSessionCookies(reply, app.config);
      return { ok: true as const };
    },
  );

  app.post(
    '/auth/logout-all',
    {
      config: { permission: 'authenticated' },
      schema: { operationId: 'logoutAll', tags: ['auth'], response: { 200: okResponse } },
    },
    async (req, reply) => {
      await service.logoutAll(requireTenant(req).id, requireAuth(req).userId);
      clearSessionCookies(reply, app.config);
      return { ok: true as const };
    },
  );

  app.post(
    '/auth/change-password',
    {
      config: { permission: 'authenticated', rateLimit: passwordRateLimit },
      schema: { operationId: 'changePassword', tags: ['auth'], body: changePasswordBody, response: { 200: okResponse } },
    },
    async (req) => {
      await service.changePassword(requireTenant(req).id, requireAuth(req), req.body);
      return { ok: true as const };
    },
  );

  app.post(
    '/auth/reset-password',
    {
      config: { public: true, rateLimit: passwordRateLimit },
      schema: { operationId: 'resetPassword', tags: ['auth'], body: resetPasswordBody, response: { 200: okResponse } },
    },
    async (req) => {
      await service.resetPassword(requireTenant(req).id, req.body.token, req.body.password);
      return { ok: true as const };
    },
  );

  app.get(
    '/me',
    {
      config: { permission: 'authenticated' },
      schema: { operationId: 'getMe', tags: ['auth'], response: { 200: meResponse } },
    },
    async (req) => {
      const tenant = requireTenant(req);
      const auth = requireAuth(req);
      const [settings] = await withTenant(tenant.id, auth.userId, (tx) =>
        tx.select().from(tenantSettings).where(eq(tenantSettings.tenantId, tenant.id)),
      );
      return {
        user: {
          id: auth.userId,
          email: auth.email,
          name: auth.name,
          role: auth.role,
          mustChangePassword: auth.mustChangePassword,
          staffId: auth.staffId,
        },
        permissions: permissionsFor(auth.role),
        tenant: { id: tenant.id, slug: tenant.slug, name: tenant.name, timezone: tenant.timezone },
        settings: settings ?? ACCOUNT_SETTINGS_DEFAULTS,
        subscription: subscriptionSummary(tenant),
        serverTime: new Date().toISOString(),
      };
    },
  );
}
