// Ortak yardımcılar. Bağımlılık yok (Node >= 22).
import http from 'node:http';
import { randomUUID } from 'node:crypto';

export const PORT = Number(process.env.PORT || 8080);
export const PASSWORD = process.env.TEST_PASSWORD || 'Test-Parola-2026';

export function raw({ slug, method = 'GET', path, body, headers = {} }) {
  const data = body === undefined ? null : JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1', port: PORT, method, path: '/api/v1' + path,
        headers: {
          host: `${slug}.localhost:${PORT}`,
          ...(data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}),
          ...(method === 'POST' ? { 'idempotency-key': randomUUID() } : {}),
          ...headers,
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = text;
          try { json = text ? JSON.parse(text) : null; } catch { /* CSV */ }
          resolve({ status: res.statusCode, body: json, headers: res.headers, code: json?.error?.code, message: json?.error?.message });
        });
      },
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

export class Session {
  constructor(slug, email, password) { Object.assign(this, { slug, email, password }); }
  async login() {
    const res = await raw({ slug: this.slug, method: 'POST', path: '/auth/login', body: { email: this.email, password: this.password }, headers: { 'x-client': 'android' } });
    if (res.status !== 200) throw new Error(`giriş başarısız ${this.email}: ${res.status} ${res.code}`);
    this.token = res.body.accessToken;
    this.refresh = res.body.refreshToken;
    this.user = res.body.user;
    return this;
  }
  async req(method, path, body, headers = {}) {
    const send = () => raw({ slug: this.slug, method, path, body, headers: { 'x-client': 'android', authorization: `Bearer ${this.token}`, ...headers } });
    let res = await send();
    if (res.status === 401 && res.code === 'UNAUTHENTICATED' && !this.noRelogin) { await this.login(); res = await send(); }
    return res;
  }
  /** Başarı beklenen istek: hata dönerse senaryo düşer. */
  async ok(method, path, body) {
    const res = await this.req(method, path, body);
    if (res.status >= 300) throw new Error(`${method} ${path} -> ${res.status} ${res.code ?? ''} ${res.message ?? ''} ${JSON.stringify(res.body?.error?.details ?? '')}`);
    return res.body;
  }
  get(path) { return this.ok('GET', path); }
  post(path, body) { return this.ok('POST', path, body); }
  patch(path, body) { return this.ok('PATCH', path, body); }
}

export const results = [];
let current = null;

export function check(cond, label) {
  current.checks.push({ ok: !!cond, label });
  return !!cond;
}
export function eq(actual, expected, label) {
  return check(JSON.stringify(actual) === JSON.stringify(expected), `${label}: beklenen ${JSON.stringify(expected)}, gelen ${JSON.stringify(actual)}`);
}
export function rejects(res, code, label) {
  return check(res.code === code, `${label}: beklenen ${code}, gelen ${res.status} ${res.code ?? 'başarılı'}`);
}
export function note(text) { current.notes.push(text); }
export class Skip extends Error {}

export async function scenario(id, title, fn) {
  if (process.env.ONLY && !new RegExp(process.env.ONLY).test(id)) return;
  current = { id, title, checks: [], notes: [], status: 'GEÇTİ' };
  try {
    await fn();
    if (current.checks.some((c) => !c.ok)) current.status = 'KALDI';
  } catch (err) {
    if (err instanceof Skip) { current.status = 'KOŞULMADI'; current.notes.push(err.message); }
    else { current.status = 'KALDI'; current.checks.push({ ok: false, label: String(err.message || err) }); }
  }
  results.push(current);
  const bad = current.checks.filter((c) => !c.ok).map((c) => c.label);
  console.log(`${current.status.padEnd(9)} ${id} ${title}${bad.length ? '\n          ✗ ' + bad.join('\n          ✗ ') : ''}${current.notes.length ? '\n          · ' + current.notes.join('\n          · ') : ''}`);
}
