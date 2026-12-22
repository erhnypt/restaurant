import type { FastifyReply } from 'fastify';
import type { Config } from '../config';
import { ACCESS_TTL_SEC, REFRESH_TTL_SEC } from './tokens';

export const ACCESS_COOKIE = 'sofra_at';
export const REFRESH_COOKIE = 'sofra_rt';
export const PLATFORM_COOKIE = 'sofra_pat';
export const PLATFORM_SESSION_TTL_SEC = 12 * 60 * 60;

/** host-only (domain verilmez), httpOnly, SameSite=Strict. */
const base = (config: Config, path: string) =>
  ({ httpOnly: true, sameSite: 'strict', secure: config.NODE_ENV === 'production', path }) as const;

export function setSessionCookies(reply: FastifyReply, config: Config, access: string, refresh: string): void {
  reply.setCookie(ACCESS_COOKIE, access, { ...base(config, '/api'), maxAge: ACCESS_TTL_SEC });
  reply.setCookie(REFRESH_COOKIE, refresh, { ...base(config, '/api/v1/auth'), maxAge: REFRESH_TTL_SEC });
}

export function clearSessionCookies(reply: FastifyReply, config: Config): void {
  reply.clearCookie(ACCESS_COOKIE, base(config, '/api'));
  reply.clearCookie(REFRESH_COOKIE, base(config, '/api/v1/auth'));
}

export function setPlatformCookie(reply: FastifyReply, config: Config, token: string): void {
  reply.setCookie(PLATFORM_COOKIE, token, { ...base(config, '/api'), maxAge: PLATFORM_SESSION_TTL_SEC });
}

export function clearPlatformCookie(reply: FastifyReply, config: Config): void {
  reply.clearCookie(PLATFORM_COOKIE, base(config, '/api'));
}
