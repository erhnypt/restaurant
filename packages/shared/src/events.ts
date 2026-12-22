export const SSE_TOPICS = [
  'orders', 'checks', 'floor', 'reservations', 'waitlist',
  'menu', 'inventory', 'staff', 'settings', 'subscription',
] as const;
export type SseTopic = (typeof SSE_TOPICS)[number];

/** SSE `data:` yükü. Yalnızca konu + kimlik; istemci ilgili sorguları yeniden çeker. */
export interface SofraEvent {
  topic: SseTopic;
  id: string | null;
}

export const PG_EVENT_CHANNEL = 'sofra_events';
