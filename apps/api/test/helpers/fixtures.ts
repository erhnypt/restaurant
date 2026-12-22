import { v7 as uuidv7 } from 'uuid';
import { eq } from 'drizzle-orm';
import * as s from '../../src/db/schema';
import { withPlatform } from '../../src/db/withPlatform';
import { withTenant } from '../../src/db/withTenant';
import type { TestTenant } from './index';

/** Kiracının HER tablosuna en az bir satır yazar; kimlikleri döndürür. */
export async function createFixtures(t: TestTenant) {
  const id = {
    section: uuidv7(), table: uuidv7(), waitlist: uuidv7(), category: uuidv7(), product: uuidv7(),
    ingredient: uuidv7(), supplier: uuidv7(), purchaseOrder: uuidv7(), purchaseOrderItem: uuidv7(),
    guest: uuidv7(), reservation: uuidv7(), check: uuidv7(), order: uuidv7(), orderItem: uuidv7(),
    payment: uuidv7(), stockMovement: uuidv7(), staff: uuidv7(), shift: uuidv7(), audit: uuidv7(),
    idempotencyKey: uuidv7(), passwordReset: uuidv7(), refreshToken: uuidv7(), invoice: uuidv7(),
    billingPayment: uuidv7(), user: t.users.waiter.id,
  };
  const tenantId = t.id;
  const at = new Date('2030-03-01T12:00:00Z');
  const later = new Date('2030-03-01T14:00:00Z');

  await withTenant(tenantId, null, async (tx) => {
    await tx.insert(s.staffMembers).values({ id: id.staff, tenantId, name: 'Fikstür Personel', department: 'service' });
    await tx.insert(s.shifts).values({ id: id.shift, tenantId, staffId: id.staff, startsAt: at, endsAt: later });
    await tx.update(s.users).set({ staffId: id.staff }).where(eq(s.users.id, t.users.waiter.id));
    await tx.insert(s.refreshTokens).values({
      id: id.refreshToken, tenantId, userId: id.user, familyId: uuidv7(), tokenHash: uuidv7(), client: 'web', expiresAt: later,
    });
    await tx.insert(s.passwordResetTokens).values({
      id: id.passwordReset, tenantId, userId: id.user, tokenHash: uuidv7(), expiresAt: later,
    });
    await tx.insert(s.idempotencyKeys).values({
      tenantId, userId: id.user, key: id.idempotencyKey, method: 'POST', path: '/x', requestHash: 'x',
    });
    await tx.insert(s.auditLogs).values({ id: id.audit, tenantId, actorType: 'system', action: 'fixture' });
    await tx.insert(s.counters).values({ tenantId, kind: 'fixture', businessDate: '2030-03-01', value: 1 });
    await tx.insert(s.sections).values({ id: id.section, tenantId, name: 'Salon' });
    await tx.insert(s.diningTables).values({
      id: id.table, tenantId, sectionId: id.section, label: 'F1', seats: 4, assignedStaffId: id.staff,
    });
    await tx.insert(s.menuCategories).values({ id: id.category, tenantId, name: 'Kategori' });
    await tx.insert(s.products).values({
      id: id.product, tenantId, categoryId: id.category, name: 'Ürün', price: 10000, vatRateBp: 1000, station: 'hot',
    });
    await tx.insert(s.suppliers).values({ id: id.supplier, tenantId, name: 'Tedarikçi' });
    await tx.insert(s.ingredients).values({
      id: id.ingredient, tenantId, name: 'Malzeme', category: 'Genel', unit: 'kg', supplierId: id.supplier,
    });
    await tx.insert(s.recipeItems).values({ tenantId, productId: id.product, ingredientId: id.ingredient, qty: 0.2 });
    await tx.insert(s.purchaseOrders).values({ id: id.purchaseOrder, tenantId, number: 1, supplierId: id.supplier });
    await tx.insert(s.purchaseOrderItems).values({
      id: id.purchaseOrderItem, tenantId, purchaseOrderId: id.purchaseOrder, ingredientId: id.ingredient, qty: 1, unitCost: 100,
    });
    await tx.insert(s.guests).values({ id: id.guest, tenantId, name: 'Misafir', phone: '+905000000000' });
    await tx.insert(s.reservations).values({
      id: id.reservation, tenantId, guestId: id.guest, guestName: 'Misafir', partySize: 2, tableId: id.table,
      startsAt: at, endsAt: later,
    });
    await tx.insert(s.checks).values({
      id: id.check, tenantId, number: 1, businessDate: '2030-03-01', channel: 'dine_in', tableId: id.table,
      guestId: id.guest, reservationId: id.reservation, serverStaffId: id.staff,
    });
    await tx.insert(s.waitlistEntries).values({ id: id.waitlist, tenantId, guestName: 'Bekleyen', partySize: 2, checkId: id.check });
    await tx.insert(s.orders).values({
      id: id.order, tenantId, checkId: id.check, number: 1, businessDate: '2030-03-01', createdBy: id.user,
    });
    await tx.insert(s.orderItems).values({
      id: id.orderItem, tenantId, orderId: id.order, productId: id.product, name: 'Ürün', station: 'hot', qty: 1,
      unitPrice: 10000, vatRateBp: 1000,
    });
    await tx.insert(s.payments).values({ id: id.payment, tenantId, checkId: id.check, method: 'cash', amount: 100, receivedBy: id.user });
    await tx.insert(s.stockMovements).values({
      id: id.stockMovement, tenantId, ingredientId: id.ingredient, type: 'count', qtyDelta: 1, orderId: id.order,
      purchaseOrderId: id.purchaseOrder, userId: id.user,
    });
  });

  await withPlatform(async (tx) => {
    const sub = (await tx.select().from(s.subscriptions).where(eq(s.subscriptions.tenantId, tenantId)))[0]!;
    await tx.insert(s.invoices).values({
      id: id.invoice, tenantId, subscriptionId: sub.id, number: `TEST-${id.invoice}`, planName: 'x', net: 100, vat: 20,
      total: 120, periodStart: at, periodEnd: later, dueAt: at, status: 'paid', paidAt: at,
    });
    await tx.insert(s.billingPayments).values({
      id: id.billingPayment, tenantId, invoiceId: id.invoice, provider: 'manual', method: 'cash', amount: 120, paidAt: at,
    });
  });
  return id;
}

export type Fixtures = Awaited<ReturnType<typeof createFixtures>>;
