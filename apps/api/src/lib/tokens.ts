import { createHash, randomBytes } from 'node:crypto';
import { jwtVerify, SignJWT } from 'jose';

export const ACCESS_TTL_SEC = 15 * 60;
export const REFRESH_TTL_SEC = 30 * 24 * 60 * 60;
export const REFRESH_REUSE_GRACE_MS = 30_000;
export const RESET_TTL_SEC = 24 * 60 * 60;

export const randomToken = (): string => randomBytes(32).toString('base64url');
export const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');

export interface AccessClaims {
  userId: string;
  tenantId: string;
  sessionId: string;
  /** Unix saniye. */
  exp: number;
}

export async function signAccessToken(
  secret: string,
  c: { userId: string; tenantId: string; sessionId: string },
  ttlSec = ACCESS_TTL_SEC,
): Promise<string> {
  return new SignJWT({ tid: c.tenantId, sid: c.sessionId })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(c.userId)
    .setAudience('tenant')
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + ttlSec)
    .sign(new TextEncoder().encode(secret));
}

export async function verifyAccessToken(secret: string, token: string): Promise<AccessClaims | null> {
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
      algorithms: ['HS256'],
      audience: 'tenant',
      requiredClaims: ['sub', 'tid', 'sid', 'exp'],
    });
    return { userId: payload.sub!, tenantId: String(payload.tid), sessionId: String(payload.sid), exp: payload.exp! };
  } catch {
    return null;
  }
}
