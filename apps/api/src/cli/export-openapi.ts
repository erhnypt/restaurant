import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { buildApp } from '../app';
import { loadConfig } from '../config';

// Ortam değişkeninden bağımsız, tekrarlanabilir çıktı.
const app = await buildApp({ config: loadConfig({ NODE_ENV: 'development' }), offline: true, logger: false });
await app.ready();
const dir = fileURLToPath(new URL('../../../../docs/', import.meta.url));
await mkdir(dir, { recursive: true });
await writeFile(`${dir}openapi.json`, `${JSON.stringify(app.swagger(), null, 2)}\n`);
await app.close();
console.log('docs/openapi.json yazıldı');
