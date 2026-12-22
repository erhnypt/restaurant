import { describe, expect, it } from 'vitest';
import { ownerQuery } from '../../helpers';
import { call, makeTable, ok, useWorld } from './setup';

const w = useWorld();
const HOUR = 3_600_000;
const at = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();
const booking = (tableId: string | null, startsAt: string, extra: object = {}) => ({
  guestName: 'Deniz Aksoy', partySize: 2, tableId, startsAt, durationMin: 60, ...extra,
});

describe('rezervasyon, bekleme listesi, misafir', () => {
  it('çakışan saat 409, bitişik saat serbest; liste ve istatistik', async () => {
    const table = await makeTable(w);
    const start = '2030-05-10T17:00:00.000Z';
    await ok(w, 'POST', '/reservations', booking(table.id, start));
    const clash = await call(w, w.waiter, 'POST', '/reservations', booking(table.id, '2030-05-10T17:30:00.000Z'));
    expect(clash.status).toBe(409);
    expect(clash.body.error.code).toBe('RESERVATION_CONFLICT');
    await ok(w, 'POST', '/reservations', booking(table.id, '2030-05-10T18:00:00.000Z'));
    const list = await ok(w, 'GET', '/reservations?from=2030-05-10&to=2030-05-10');
    expect(list.data).toHaveLength(2);
    const stats = await ok(w, 'GET', '/reservations/stats?from=2030-05-09&to=2030-05-10');
    expect(stats.days).toEqual([
      { date: '2030-05-09', count: 0, covers: 0 },
      { date: '2030-05-10', count: 2, covers: 4 },
    ]);
    expect((await call(w, w.kitchen, 'GET', '/reservations?from=2030-05-10&to=2030-05-10')).status).toBe(403);
  });

  it('yakın rezervasyonlu masa 409, force ile geçilir; rezervasyon oturtulup kapanır', async () => {
    const table = await makeTable(w);
    const r = await ok(w, 'POST', '/reservations', booking(table.id, at(1)));
    const soon = await call(w, w.waiter, 'POST', '/checks', { tableId: table.id });
    expect(soon.body.error.code).toBe('TABLE_RESERVED_SOON');
    const floor = await ok(w, 'GET', '/floor');
    expect(floor.tables.find((t: { id: string }) => t.id === table.id).status).toBe('reserved');

    const direct = await call(w, w.owner, 'POST', `/reservations/${r.id}/status`, { to: 'seated' });
    expect(direct.body.error.code).toBe('INVALID_TRANSITION');
    const check = await ok(w, 'POST', `/reservations/${r.id}/seat`, {}, w.waiter);
    expect(check).toMatchObject({ reservationId: r.id, tableId: table.id, customerName: 'Deniz Aksoy', partySize: 2 });
    expect((await call(w, w.owner, 'POST', `/reservations/${r.id}/seat`, {})).status).toBe(409);
    await ok(w, 'POST', `/checks/${check.id}/void`, { reason: 'kalktı' });
    const [row] = await ownerQuery<{ status: string }>('select status from reservations where id = $1', [r.id]);
    expect(row!.status).toBe('cancelled');
  });

  it('başka masaya oturtmada geç saatli çakışma force ile geçilir', async () => {
    const [from, to] = [await makeTable(w), await makeTable(w)];
    const r = await ok(w, 'POST', '/reservations', booking(from.id, at(0.5), { durationMin: 240 }));
    const later = await ok(w, 'POST', '/reservations', booking(to.id, at(3)));
    const seat = (body: object) => call(w, w.waiter, 'POST', `/reservations/${r.id}/seat`, { tableId: to.id, ...body });
    const blocked = await seat({});
    expect(blocked.status).toBe(409);
    expect(blocked.body.error).toMatchObject({ code: 'TABLE_RESERVED_SOON', details: { reservationId: later.id } });
    const seated = await seat({ force: true });
    expect(seated.status).toBe(201);
    expect(seated.body.tableId).toBe(to.id);
  });

  it('bekleme listesinden oturtma; geçmişi olan masa pasifleşir, açık adisyonlu masa silinemez', async () => {
    const table = await makeTable(w);
    const entry = await ok(w, 'POST', '/waitlist', { guestName: 'Ece', partySize: 3, phone: '0532 111 22 33' }, w.waiter);
    expect(entry.phone).toBe('+905321112233');
    const check = await ok(w, 'POST', `/waitlist/${entry.id}/seat`, { tableId: table.id }, w.waiter);
    expect(check.partySize).toBe(3);
    expect((await ok(w, 'GET', '/waitlist')).data).toEqual([]);
    for (const res of [
      await call(w, w.owner, 'DELETE', `/tables/${table.id}`),
      await call(w, w.owner, 'PATCH', `/tables/${table.id}`, { isActive: false }),
    ]) {
      expect(res.body.error.code).toBe('TABLE_OCCUPIED');
    }
    await ok(w, 'POST', `/checks/${check.id}/void`, { reason: 'x' });
    await ok(w, 'DELETE', `/tables/${table.id}`);
    const [row] = await ownerQuery<{ is_active: boolean }>('select is_active from dining_tables where id = $1', [table.id]);
    expect(row!.is_active).toBe(false);
  });

  it('misafir listesi segment süzgeci: vip, alerji, yeni, müdavim; sayfalamayla birlikte', async () => {
    const make = (name: string, extra: object = {}) => ok(w, 'POST', '/guests', { name: `Segment ${name}`, ...extra });
    const vip = await make('Vip', { isVip: true });
    const allergic = await make('Alerji', { allergies: ['süt'] });
    const regular = await make('Müdavim');
    await ownerQuery(
      `insert into checks (tenant_id, id, number, business_date, channel, status, guest_id, closed_at)
       select tenant_id, gen_random_uuid(), 9000 + n, current_date, 'takeaway', 'closed', id, now()
       from guests, generate_series(1, 5) n where id = $1`,
      [regular.id],
    );
    const ids = async (segment: string) =>
      (await ok(w, 'GET', `/guests?q=Segment&segment=${segment}`)).data.map((g: { id: string }) => g.id).sort();
    expect(await ids('vip')).toEqual([vip.id]);
    expect(await ids('allergy')).toEqual([allergic.id]);
    expect(await ids('regular')).toEqual([regular.id]);
    expect(await ids('new')).toEqual([vip.id, allergic.id].sort());
    const first = await ok(w, 'GET', '/guests?q=Segment&segment=new&limit=1');
    const second = await ok(w, 'GET', `/guests?q=Segment&segment=new&limit=1&cursor=${first.nextCursor}`);
    expect([first.data[0].id, second.data[0].id].sort()).toEqual([vip.id, allergic.id].sort());
    expect((await call(w, w.owner, 'GET', '/guests?segment=x')).status).toBe(400);
  });

  it('anonymize misafiri ve tüm kopyaları temizler', async () => {
    const phone = '+905339998877';
    const guest = await ok(w, 'POST', '/guests', { name: 'Gizli Kişi', phone, allergies: ['fıstık'] });
    expect((await call(w, w.owner, 'POST', '/guests', { name: 'x', phone })).body.error.code).toBe('GUEST_PHONE_TAKEN');
    const table = await makeTable(w);
    const r = await ok(w, 'POST', '/reservations', booking(table.id, at(48), { phone, allergies: ['fıstık'] }));
    expect(r.guestId).toBe(guest.id);
    const delivery = await ok(w, 'POST', '/checks', {
      channel: 'delivery', guestId: guest.id, deliveryAddress: 'Gizli Sokak 1',
    });
    await ok(w, 'POST', '/waitlist', { guestName: 'Gizli Kişi', partySize: 2, phone });
    expect((await ok(w, 'GET', '/guests?q=gizli')).data).toHaveLength(1);

    expect((await call(w, w.cashier, 'POST', `/guests/${guest.id}/anonymize`)).status).toBe(403);
    const cleared = await ok(w, 'POST', `/guests/${guest.id}/anonymize`);
    expect(cleared).toMatchObject({ phone: null, allergies: [] });
    expect((await ok(w, 'GET', `/checks/${delivery.id}`))).toMatchObject({ customerPhone: null, deliveryAddress: null });
    for (const table of ['guests', 'reservations', 'checks', 'waitlist_entries']) {
      const rows = await ownerQuery(`select 1 from ${table} t where t::text like '%Gizli%' or t::text like '%9998877%' or t::text like '%fıstık%'`);
      expect(rows, table).toEqual([]);
    }
  });
});
