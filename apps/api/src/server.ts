import { buildApp } from './app';
import { loadConfig, loadEnvFile } from './config';
import { closePools } from './db/pools';
import { startJobs } from './jobs';

loadEnvFile();
const config = loadConfig();
const app = await buildApp({ config });
const stopJobs = startJobs(app);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void stopJobs()
      .then(() => app.close())
      .then(closePools)
      .then(() => process.exit(0));
  });
}

// API_HOST: kapsayıcıda geliştirme kipiyle çalışırken (infra/docker-compose.local.yml) 0.0.0.0 gerekir.
const host = process.env.API_HOST || (config.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');
await app.listen({ port: config.API_PORT, host });
