import { z } from 'zod';
import { requireAuth, requireTenant, type App } from '../../types';

const HEARTBEAT_MS = 25_000;

export default async function routes(app: App): Promise<void> {
  app.get(
    '/events',
    {
      config: { permission: 'authenticated' },
      schema: {
        operationId: 'streamEvents',
        tags: ['events'],
        description: 'text/event-stream. Her `data:` satırı {topic, id}. Access token bitince bağlantı kapanır.',
        response: { 200: z.string() },
      },
    },
    (req, reply) => {
      const tenant = requireTenant(req);
      const { exp } = requireAuth(req);
      reply.hijack();
      const res = reply.raw;
      res.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        connection: 'keep-alive',
        'x-accel-buffering': 'no',
      });
      res.write('retry: 3000\n: connected\n\n');

      let closed = false;
      const write = (chunk: string) => {
        if (!closed) res.write(chunk);
      };
      const close = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        clearTimeout(expiry);
        unsubscribe();
        res.end();
      };
      const heartbeat = setInterval(() => write(': ping\n\n'), HEARTBEAT_MS);
      const expiry = setTimeout(close, Math.max(0, exp * 1000 - Date.now()));
      const unsubscribe = app.events.subscribe(tenant.id, {
        send: (event) => write(`data: ${JSON.stringify(event)}\n\n`),
        close,
      });
      req.raw.on('close', close);
    },
  );
}
