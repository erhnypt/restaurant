import { fileURLToPath } from 'node:url';
import { loadEnvFile, ownerDatabaseUrl } from '../config';
import { migrate } from '../db/migrate';

loadEnvFile();
const dir = process.env.MIGRATIONS_DIR ?? fileURLToPath(new URL('../../migrations', import.meta.url));
const applied = await migrate(ownerDatabaseUrl(), dir, (m) => console.log(m));
console.log(applied.length ? `${applied.length} migration uygulandı.` : 'Şema güncel.');
