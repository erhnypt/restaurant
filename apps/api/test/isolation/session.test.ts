import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { withTenant } from '../../src/db/withTenant';
import { notify } from '../../src/lib/notify';
import type { App } from '../../src/types';
import { createTestApp, createTestTenant, injectAs, loginAs, type Session, type TestTenant } from '../helpers';

let app: App;
let ta: TestTenant;
let tb: TestTenant;
let a: Session;
let port: number;

beforeAll(async () => {
  app = await createTestApp();
  [ta, tb] = [await createTestTenant(), await createTestTenant()];
  a = await loginAs(app, ta, 'owner');
  await app.listen({ port: 0, host: '127.0.0.1' });
  port = (app.server.address() as AddressInfo).port;
});
afterAll(async () => app.close());

/** SSE akışını açar; gelen metni biriktirir. */
function openStream(session: Session, host = session.tenant.host) {
  let text = '';
  return new Promise<{ status: number; text: () => string; done: Promise<void>; close: () => void }>((resolve, reject) => {
    const req = http.get(
      { port, host: '127.0.0.1', path: '/api/v1/events', headers: { host, authorization: `Bearer ${session.accessToken}` } },
      (res) => {
        res.setEncoding('utf8');
        const done = new Promise<void>((r) => res.on('close', () => r()));
        res.on('data', (c: string) => (text += c));
        res.once('data', () => resolve({ status: res.statusCode!, text: () => text, done, close: () => req.destroy() }));
      },
    );
    req.on('error', reject);
  });
}

async function until(cond: () => boolean) {
  for (let i = 0; i < 200 && !cond(); i++) await new Promise((r) => setTimeout(r, 10));
  expect(cond()).toBe(true);
}

describe('7. oturum kiracıya bağlı', () => {
  it('A token’ı B host’unda 401', async () => {
    expect((await injectAs(app, a, { url: '/me' })).statusCode).toBe(200);
    expect((await injectAs(app, a, { url: '/me', headers: { host: tb.host } })).statusCode).toBe(401);
    const viaApi = await injectAs(app, a, { url: '/me', headers: { host: 'api.localhost', 'x-tenant': tb.slug } });
    expect(viaApi.statusCode).toBe(401);
    const own = await injectAs(app, a, { url: '/me', headers: { host: 'api.localhost', 'x-tenant': ta.slug } });
    expect(own.statusCode).toBe(200);
  });

  it('SSE: A, B olaylarını almaz', async () => {
    const stream = await openStream(a);
    expect(stream.status).toBe(200);
    const [mine, theirs] = ['0190a000-0000-7000-8000-00000000000a', '0190a000-0000-7000-8000-00000000000b'];
    await withTenant(tb.id, null, (tx) => notify(tx, tb.id, 'orders', theirs));
    await withTenant(ta.id, null, (tx) => notify(tx, ta.id, 'orders', mine));
    await until(() => stream.text().includes(mine));
    expect(stream.text()).toContain(`data: {"topic":"orders","id":"${mine}"}`);
    expect(stream.text()).not.toContain(theirs);
    stream.close();
  });

  it('geri alınan transaction olay yayınlamaz; access token bitince akış kapanır', async () => {
    const { signAccessToken } = await import('../../src/lib/tokens');
    const short = {
      ...a,
      accessToken: await signAccessToken(
        app.config.JWT_SECRET,
        { userId: a.user.id, tenantId: ta.id, sessionId: a.sessionId },
        2,
      ),
    };
    const stream = await openStream(short);
    await withTenant(ta.id, null, async (tx) => {
      await notify(tx, ta.id, 'menu', 'geri-alinan');
      throw new Error('rollback');
    }).catch(() => {});
    await stream.done;
    expect(stream.text()).not.toContain('geri-alinan');
  });
});
