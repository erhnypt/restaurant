import { and, asc, gte, isNull, lt, sql } from 'drizzle-orm';
import { addDays, businessDayRange, DEFAULT_DAY_START_HOUR, MAX_RANGE_DAYS, zonedParts } from '@sofra/shared';
import { guests, tenantSettings } from '../../db/schema';
import { withTenant, type Tx } from '../../db/withTenant';
import { audit } from '../../lib/audit';
import { currentBusinessDate } from '../../lib/businessDay';
import { AppError } from '../../lib/errors';
import type { AuthContext, TenantContext } from '../../types';
import { money, toCsv } from './csv';

const DEFAULT_DAYS = 30;
const CHANNELS: Record<string, string> = { dine_in: 'Salon', takeaway: 'Gel-al', delivery: 'Paket servis' };
const STATUSES: Record<string, string> = { closed: 'Kapalı', open: 'Açık', void: 'İptal' };

export interface Range {
  from?: string;
  to?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

function localTime(d: Date | null, timeZone: string): string {
  if (!d) return '';
  const p = zonedParts(d, timeZone);
  return `${p.year}-${pad(p.month)}-${pad(p.day)} ${pad(p.hour)}:${pad(p.minute)}`;
}

const log = (tx: Tx, t: TenantContext, a: AuthContext, kind: string, rows: number) =>
  audit(tx, {
    tenantId: t.id,
    actor: { type: 'user', id: a.userId, name: a.name },
    action: `export.${kind}`,
    entityType: 'export',
    data: { rows },
  });

/** Boş uçlar: bitiş bugün, başlangıç bitişten 29 gün önce. */
export const salesCsv = (t: TenantContext, a: AuthContext, range: Range) =>
  withTenant(t.id, a.userId, async (tx) => {
    const to = range.to ?? (await currentBusinessDate(tx, t));
    const from = range.from ?? addDays(to, -(DEFAULT_DAYS - 1));
    if (from > to || (Date.parse(to) - Date.parse(from)) / 86_400_000 >= MAX_RANGE_DAYS) {
      throw new AppError('VALIDATION_ERROR', { details: [{ path: 'from', message: 'Geçersiz tarih aralığı.' }] });
    }
    const { rows } = await tx.execute<{
      date: string; number: number; channel: string; status: string; party_size: number; closed_at: string | null;
      subtotal: string; discount: string; tax_total: string; total: string;
    }>(sql`
      select business_date::text as date, number, channel, status, party_size, closed_at, subtotal, discount, tax_total, total
      from checks where status = 'closed' and business_date between ${from} and ${to}
      order by business_date, number`);
    await log(tx, t, a, 'sales', rows.length);
    return toCsv(
      ['İş günü', 'Adisyon no', 'Kanal', 'Durum', 'Kişi', 'Kapanış', 'Ara toplam', 'İndirim', 'KDV', 'Toplam'],
      rows.map((r) => [
        r.date,
        r.number,
        CHANNELS[r.channel],
        STATUSES[r.status],
        r.party_size,
        localTime(r.closed_at ? new Date(r.closed_at) : null, t.timezone),
        money(Number(r.subtotal)),
        money(Number(r.discount)),
        money(Number(r.tax_total)),
        money(Number(r.total)),
      ]),
    );
  });

/** Aralık verilmezse tüm misafirler; verilirse kayıt tarihine göre. Anonimleştirilenler dışarıda. */
export const guestsCsv = (t: TenantContext, a: AuthContext, range: Range) =>
  withTenant(t.id, a.userId, async (tx) => {
    const [settings] = await tx.select({ hour: tenantSettings.dayStartHour }).from(tenantSettings);
    const hour = settings?.hour ?? DEFAULT_DAY_START_HOUR;
    const rows = await tx
      .select()
      .from(guests)
      .where(
        and(
          isNull(guests.anonymizedAt),
          range.from ? gte(guests.createdAt, businessDayRange(range.from, hour, t.timezone).from) : undefined,
          range.to ? lt(guests.createdAt, businessDayRange(range.to, hour, t.timezone).to) : undefined,
        ),
      )
      .orderBy(asc(guests.name), asc(guests.id));
    await log(tx, t, a, 'guests', rows.length);
    return toCsv(
      ['Ad', 'Telefon', 'E-posta', 'Etiketler', 'Alerjiler', 'VIP', 'Not', 'Kayıt tarihi'],
      rows.map((g) => [
        g.name,
        g.phone,
        g.email,
        g.tags.join(', '),
        g.allergies.join(', '),
        g.isVip ? 'Evet' : 'Hayır',
        g.notes,
        localTime(g.createdAt, t.timezone),
      ]),
    );
  });
