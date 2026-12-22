#!/usr/bin/env node
/**
 * Android sözleşme denemesi: api.BASE host'u, X-Tenant + Bearer + X-Client: android, çerez yok.
 * Giriş → adisyon + sipariş (idempotent) → SSE olayı → refresh rotasyonu → yetki/kiracı sınırları → temizlik → çıkış.
 *
 *   npm run android:contract              # çalışan `npm run dev` API'si ve demo seed ile
 *   API_URL=https://api.alanadiniz.com BASE_DOMAIN=alanadiniz.com TENANT=isletme EMAIL=.. PASSWORD=.. node scripts/android-contract.mjs
 *
 * Kullanıcının orders.create + orders.void izni olmalı (kasiyer ve üstü). Açılan paket adisyon sonunda iptal edilir.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import http from 'node:http';
import https from 'node:https';

const API = new URL(process.env.API_URL ?? `http://127.0.0.1:${process.env.API_PORT ?? 3000}`);
const HOST = `api.${process.env.BASE_DOMAIN ?? 'localhost'}`;
const TENANT = process.env.TENANT ?? 'demo';
const EMAIL = process.env.EMAIL ?? 'kasa@demo.test';
const PASSWORD = process.env.PASSWORD ?? 'demo-parola-2026';

let access = '';
let refresh;

/** fetch Host başlığını değiştirmeye izin vermez; api.localhost da Node'da çözülmeyebilir. */
function open(method, path, { body, headers = {}, auth = true, tenant = TENANT } = {}) {
  const payload = body === undefined ? undefined : JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = (API.protocol === 'https:' ? https : http).request(
      {
        hostname: API.hostname, port: API.port, method, path: `/api/v1${path}`, servername: HOST, agent: false,
        headers: {
          host: HOST,
          'x-client': 'android',
          ...(tenant ? { 'x-tenant': tenant } : {}),
          ...(auth && access ? { authorization: `Bearer ${access}` } : {}),
          ...(payload ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) } : {}),
          ...headers,
        },
      },
      resolve,
    );
    req.on('error', reject);
    req.end(payload);
  });
}
async function call(method, path, options) {
  const res = await open(method, path, options);
  let text = '';
  for await (const chunk of res) text += chunk;
  // Çıkış ucu çerezleri boşaltır (Max-Age=0); değer taşıyan çerez olmamalı.
  const cookies = (res.headers['set-cookie'] ?? []).filter((c) => !/^[^=]+=;/.test(c));
  assert.deepEqual(cookies, [], `${method} ${path}: android yanıtında çerez olmamalı`);
  return { status: res.statusCode, body: text ? JSON.parse(text) : null };
}
async function ok(method, path, options) {
  const res = await call(method, path, options);
  assert.ok(res.status < 300, `${method} ${path} → ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}
async function fails(code, method, path, options) {
  const res = await call(method, path, options);
  assert.equal(res.body?.error?.code, code, `${method} ${path} → ${res.status} ${JSON.stringify(res.body)}`);
  assert.ok(res.body.error.message && res.body.error.requestId, 'hata gövdesi message ve requestId taşımalı');
}

/** Satır satır SSE okur; `next(topic, id)` beklenen olayı 5 sn içinde döndürür. */
async function subscribe() {
  const res = await open('GET', '/events');
  assert.equal(res.statusCode, 200);
  assert.match(res.headers['content-type'], /^text\/event-stream/);
  const seen = [];
  let wake = () => {};
  let buffer = '';
  let connected = false;
  res.setEncoding('utf8');
  res.on('data', (chunk) => {
    buffer += chunk;
    const parts = buffer.split('\n\n');
    buffer = parts.pop();
    for (const part of parts) {
      if (part.includes(': connected')) connected = true;
      const data = part.split('\n').find((l) => l.startsWith('data: '));
      if (data) seen.push(JSON.parse(data.slice(6)));
    }
    wake();
  });
  const until = async (test, what) => {
    const deadline = Date.now() + 5000;
    for (;;) {
      const hit = test();
      if (hit) return hit;
      const left = deadline - Date.now();
      assert.ok(left > 0, `SSE: 5 sn içinde gelmedi: ${what}`);
      await new Promise((resolve) => {
        wake = resolve;
        setTimeout(resolve, left);
      });
    }
  };
  await until(() => connected, 'bağlantı');
  return {
    next: (topic, id) => until(() => seen.find((e) => e.topic === topic && (!id || e.id === id)), `${topic} ${id ?? ''}`),
    close: () => res.destroy(),
  };
}

let step = 0;
const pass = (text) => console.log(`  ✓ ${++step}. ${text}`);
console.log(`${API.origin}  Host: ${HOST}  X-Tenant: ${TENANT}  ${EMAIL}`);

const meta = await ok('GET', '/meta', { tenant: null });
assert.ok(meta.minAndroidVersion >= 1);
const shop = await ok('GET', `/public/tenants/${TENANT}`, { tenant: null });
pass(`işletme kodu çözüldü: ${shop.name} (minAndroidVersion ${meta.minAndroidVersion})`);

await fails('TENANT_REQUIRED', 'POST', '/auth/login', { tenant: null, body: { email: EMAIL, password: PASSWORD } });
await fails('INVALID_CREDENTIALS', 'POST', '/auth/login', { body: { email: EMAIL, password: 'yanlis-parola-000' } });
const session = await ok('POST', '/auth/login', { body: { email: EMAIL, password: PASSWORD, deviceName: 'Sözleşme denemesi' } });
({ accessToken: access, refreshToken: refresh } = session);
assert.ok(access && refresh && session.expiresIn > 0, 'token’lar gövdede dönmeli');
pass(`giriş: ${session.user.name} (${session.user.role}), token’lar gövdede, çerez yok`);

const me = await ok('GET', '/me');
assert.equal(me.tenant.slug, TENANT);
for (const p of ['orders.create', 'orders.void']) assert.ok(me.permissions.includes(p), `kullanıcıda ${p} izni yok`);
await fails('UNAUTHENTICATED', 'GET', '/me', { auth: false });
await fails('TENANT_REQUIRED', 'GET', '/me', { tenant: null });
await fails('TENANT_NOT_FOUND', 'GET', '/me', { tenant: 'olmayan-isletme' });
if (process.env.OTHER_TENANT ?? TENANT === 'demo') {
  await fails('UNAUTHENTICATED', 'GET', '/me', { tenant: process.env.OTHER_TENANT ?? 'ikinci' });
}
pass('Bearer ile /me; eksik/yanlış/başka kiracı reddedildi');

const stream = await subscribe();
pass('SSE bağlandı');

const products = (await ok('GET', '/menu/products')).data.filter((p) => !p.soldOut);
assert.ok(products.length, 'satılabilir ürün yok');
const checkBody = { channel: 'takeaway', customerName: 'Android Denemesi', partySize: 1 };
await fails('IDEMPOTENCY_KEY_REQUIRED', 'POST', '/checks', { body: checkBody });
const checkKey = { 'idempotency-key': randomUUID() };
const check = await ok('POST', '/checks', { body: checkBody, headers: checkKey });
assert.equal((await ok('POST', '/checks', { body: checkBody, headers: checkKey })).id, check.id, 'tekrar aynı adisyonu döndürmeli');
await fails('IDEMPOTENCY_KEY_REUSED', 'POST', '/checks', { body: { ...checkBody, partySize: 2 }, headers: checkKey });

const orderBody = { items: [{ productId: products[0].id, qty: 2, note: 'deneme' }] };
const orderKey = { 'idempotency-key': randomUUID() };
const ordered = await ok('POST', `/checks/${check.id}/orders`, { body: orderBody, headers: orderKey });
const again = await ok('POST', `/checks/${check.id}/orders`, { body: orderBody, headers: orderKey });
assert.equal(again.orders.length, 1, 'yeniden deneme ikinci fiş açmamalı');
assert.equal(ordered.total, products[0].price * 2, 'tutarı sunucu belirler');
const [order] = ordered.orders;
pass(`sipariş: adisyon #${check.number}, fiş #${order.number}, ${ordered.total} kuruş; tekrar denemede tek kayıt`);

await stream.next('checks', check.id);
await stream.next('orders', order.id);
pass('SSE: checks ve orders olayları geldi');

const old = { access, refresh };
const renewed = await ok('POST', '/auth/refresh', { auth: false, body: { refreshToken: old.refresh } });
assert.ok(renewed.refreshToken && renewed.refreshToken !== old.refresh, 'refresh token dönmeli');
({ accessToken: access, refreshToken: refresh } = renewed);
await ok('GET', `/orders/${order.id}`);
const lost = await ok('POST', '/auth/refresh', { auth: false, body: { refreshToken: old.refresh } });
assert.ok(lost.refreshToken, 'kaybolan yanıt için 30 sn tolerans');
await fails('INVALID_REFRESH_TOKEN', 'POST', '/auth/refresh', { auth: false, body: { refreshToken: 'gecersiz'.repeat(5) } });
pass('refresh: token döndü, yeni token çalışıyor, 30 sn toleransı var');

const second = await subscribe();
await ok('POST', `/orders/${order.id}/status`, { body: { to: 'cancelled', reason: 'sözleşme denemesi' } });
await second.next('orders', order.id);
const voided = await ok('POST', `/checks/${check.id}/void`, { body: { reason: 'sözleşme denemesi' } });
assert.equal(voided.status, 'void');
pass('yeni token ile SSE yeniden bağlandı; deneme adisyonu iptal edildi');

stream.close();
second.close();
await ok('POST', '/auth/logout', { body: { refreshToken: refresh } });
await fails('UNAUTHENTICATED', 'GET', '/me');
await fails('INVALID_REFRESH_TOKEN', 'POST', '/auth/refresh', { auth: false, body: { refreshToken: refresh } });
pass('çıkış: access ve refresh anında geçersiz');
console.log('Android sözleşmesi: tamam');
