import pg from 'pg';
import { PG_EVENT_CHANNEL, SSE_TOPICS, type SofraEvent } from '@sofra/shared';
import { invalidateTenantCache } from './tenant';

export interface Subscriber {
  send(event: SofraEvent): void;
  close(): void;
}

/** Tek LISTEN bağlantısı; olayları kiracıya göre dağıtır. */
export class EventHub {
  private readonly subscribers = new Map<string, Set<Subscriber>>();
  private client: pg.Client | null = null;
  private retry: NodeJS.Timeout | null = null;
  private stopped = true;

  constructor(private readonly log: (msg: string) => void = () => {}) {}

  async start(connectionString: string): Promise<void> {
    this.stopped = false;
    await this.connect(connectionString);
  }

  private async connect(connectionString: string): Promise<void> {
    const client = new pg.Client({ connectionString });
    const lost = () => {
      if (this.client !== client) return;
      this.client = null;
      // İstemciler yeniden bağlanıp sorgularını tazelesin (kaçan olay telafisi).
      this.closeAll();
      this.schedule(connectionString);
    };
    client.on('error', (err) => {
      this.log(`LISTEN bağlantısı: ${err.message}`);
      lost();
    });
    client.on('end', lost);
    client.on('notification', (n) => this.dispatch(n.payload));
    await client.connect();
    await client.query(`LISTEN ${PG_EVENT_CHANNEL}`);
    this.client = client;
  }

  private schedule(connectionString: string): void {
    if (this.stopped || this.retry) return;
    this.retry = setTimeout(() => {
      this.retry = null;
      // Kopukken bağlanan istemciler de olay kaçırmış olabilir: yeniden bağlansınlar.
      const resync = () => {
        invalidateTenantCache();
        this.closeAll();
      };
      this.connect(connectionString).then(resync, (err: Error) => {
        this.log(`LISTEN yeniden bağlanamadı: ${err.message}`);
        this.schedule(connectionString);
      });
    }, 1000);
  }

  private dispatch(payload: string | undefined): void {
    try {
      const { tenantId, topic, id } = JSON.parse(payload ?? '') as SofraEvent & { tenantId: string };
      if (!SSE_TOPICS.includes(topic)) return;
      if (topic === 'subscription' || topic === 'settings') invalidateTenantCache(tenantId);
      for (const s of this.subscribers.get(tenantId) ?? []) s.send({ topic, id: id ?? null });
    } catch {
      this.log('geçersiz olay yükü');
    }
  }

  subscribe(tenantId: string, subscriber: Subscriber): () => void {
    let set = this.subscribers.get(tenantId);
    if (!set) this.subscribers.set(tenantId, (set = new Set()));
    set.add(subscriber);
    return () => {
      set.delete(subscriber);
      if (set.size === 0 && this.subscribers.get(tenantId) === set) this.subscribers.delete(tenantId);
    };
  }

  closeAll(): void {
    for (const set of [...this.subscribers.values()]) for (const s of [...set]) s.close();
    this.subscribers.clear();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    this.closeAll();
    const client = this.client;
    this.client = null;
    await client?.end();
  }
}
