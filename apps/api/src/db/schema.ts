/**
 * Drizzle tablo tanımları. Şemanın kaynağı migrations/*.sql'dir; bu dosya onu yansıtır
 * (test/isolation/schema.test.ts kolonları karşılaştırır). Kısıt/indeks burada tanımlanmaz.
 */
import { bigint, boolean, date, integer, jsonb, numeric, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { v7 as uuidv7 } from 'uuid';
import type {
  BillingMethod, Channel, CheckStatus, ClientKind, MovementType, NotificationPrefs, OpeningHours, OrderStatus,
  PaymentMethod, PlanFeature, ReservationStatus, Role, Station, SubscriptionStatus,
} from '@sofra/shared';

const id = () => uuid('id').primaryKey().$defaultFn(() => uuidv7());
const tenantId = () => uuid('tenant_id').notNull();
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
const createdAt = () => ts('created_at').notNull().defaultNow();
/** DB tetikleyicisi günceller. */
const updatedAt = () => ts('updated_at').notNull().defaultNow();
const money = (name: string) => bigint(name, { mode: 'number' });
const qty = (name: string) => numeric(name, { precision: 12, scale: 3, mode: 'number' });
const day = (name: string) => date(name, { mode: 'string' });

export const tenants = pgTable('tenants', {
  id: id(),
  slug: text('slug').notNull(),
  name: text('name').notNull(),
  timezone: text('timezone').notNull().default('Europe/Istanbul'),
  deletedAt: ts('deleted_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const plans = pgTable('plans', {
  id: id(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  priceMonthly: money('price_monthly').notNull(),
  maxUsers: integer('max_users'),
  maxTables: integer('max_tables'),
  features: text('features').array().$type<PlanFeature[]>().notNull().default([]),
  isPublic: boolean('is_public').notNull().default(true),
  sort: integer('sort').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const platformAdmins = pgTable('platform_admins', {
  id: id(),
  email: text('email').notNull(),
  passwordHash: text('password_hash').notNull(),
  name: text('name').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const platformSessions = pgTable('platform_sessions', {
  id: id(),
  adminId: uuid('admin_id').notNull(),
  tokenHash: text('token_hash').notNull(),
  expiresAt: ts('expires_at').notNull(),
  createdAt: createdAt(),
});

export const subscriptions = pgTable('subscriptions', {
  id: id(),
  tenantId: tenantId(),
  planId: uuid('plan_id').notNull(),
  status: text('status').$type<SubscriptionStatus>().notNull(),
  isTrial: boolean('is_trial').notNull().default(false),
  paidThrough: ts('paid_through').notNull(),
  anchorDay: integer('anchor_day').notNull(),
  priceMonthly: money('price_monthly').notNull(),
  cancelAtPeriodEnd: boolean('cancel_at_period_end').notNull().default(false),
  manualSuspendedAt: ts('manual_suspended_at'),
  suspendReason: text('suspend_reason'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const invoices = pgTable('invoices', {
  id: id(),
  tenantId: tenantId(),
  subscriptionId: uuid('subscription_id').notNull(),
  number: text('number').notNull(),
  status: text('status').$type<'open' | 'paid' | 'void'>().notNull().default('open'),
  planName: text('plan_name').notNull(),
  net: money('net').notNull(),
  vat: money('vat').notNull(),
  total: money('total').notNull(),
  periodStart: ts('period_start').notNull(),
  periodEnd: ts('period_end').notNull(),
  dueAt: ts('due_at').notNull(),
  paidAt: ts('paid_at'),
  externalInvoiceNo: text('external_invoice_no'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const billingPayments = pgTable('billing_payments', {
  id: id(),
  tenantId: tenantId(),
  invoiceId: uuid('invoice_id').notNull(),
  provider: text('provider').notNull(),
  providerRef: text('provider_ref'),
  method: text('method').$type<BillingMethod>().notNull(),
  amount: money('amount').notNull(),
  paidAt: ts('paid_at').notNull(),
  reference: text('reference'),
  note: text('note'),
  recordedByAdminId: uuid('recorded_by_admin_id'),
  createdAt: createdAt(),
});

export const tenantSettings = pgTable('tenant_settings', {
  tenantId: uuid('tenant_id').primaryKey(),
  address: text('address'),
  phone: text('phone'),
  email: text('email'),
  taxOffice: text('tax_office'),
  taxNo: text('tax_no'),
  dayStartHour: integer('day_start_hour').notNull().default(5),
  ticketTargetMin: integer('ticket_target_min').notNull().default(15),
  tableTurnMin: integer('table_turn_min').notNull().default(90),
  coversGoal: integer('covers_goal').notNull().default(100),
  defaultReservationMin: integer('default_reservation_min').notNull().default(120),
  defaultVatBp: integer('default_vat_bp').notNull().default(1000),
  loyaltyPointsPer100: integer('loyalty_points_per_100').notNull().default(5),
  loyaltyPointValue: money('loyalty_point_value').notNull().default(100),
  openingHours: jsonb('opening_hours').$type<OpeningHours>().notNull().default({}),
  notificationPrefs: jsonb('notification_prefs').$type<NotificationPrefs>().notNull().default({}),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const staffMembers = pgTable('staff_members', {
  id: id(),
  tenantId: tenantId(),
  name: text('name').notNull(),
  department: text('department').$type<'kitchen' | 'service' | 'bar' | 'management'>().notNull(),
  title: text('title'),
  phone: text('phone'),
  hourlyWage: money('hourly_wage').notNull().default(0),
  weeklyHours: integer('weekly_hours').notNull().default(45),
  color: text('color').$type<'plum' | 'blue' | 'green' | 'amber' | 'red' | 'teal' | 'slate' | 'rose'>().notNull().default('plum'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const shifts = pgTable('shifts', {
  id: id(),
  tenantId: tenantId(),
  staffId: uuid('staff_id').notNull(),
  startsAt: ts('starts_at').notNull(),
  endsAt: ts('ends_at').notNull(),
  breakMin: integer('break_min').notNull().default(0),
  /** Vardiyanın saat ücreti; veritabanı tetikleyicisi doldurur. */
  hourlyWage: bigint('hourly_wage', { mode: 'number' }).notNull().default(0),
  note: text('note'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const users = pgTable('users', {
  id: id(),
  tenantId: tenantId(),
  email: text('email').notNull(),
  passwordHash: text('password_hash').notNull(),
  name: text('name').notNull(),
  role: text('role').$type<Role>().notNull(),
  isActive: boolean('is_active').notNull().default(true),
  mustChangePassword: boolean('must_change_password').notNull().default(false),
  staffId: uuid('staff_id'),
  lastLoginAt: ts('last_login_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const refreshTokens = pgTable('refresh_tokens', {
  id: id(),
  tenantId: tenantId(),
  userId: uuid('user_id').notNull(),
  familyId: uuid('family_id').notNull(),
  tokenHash: text('token_hash').notNull(),
  client: text('client').$type<ClientKind>().notNull(),
  deviceName: text('device_name'),
  expiresAt: ts('expires_at').notNull(),
  rotatedAt: ts('rotated_at'),
  revokedAt: ts('revoked_at'),
  createdAt: createdAt(),
});

export const passwordResetTokens = pgTable('password_reset_tokens', {
  id: id(),
  tenantId: tenantId(),
  userId: uuid('user_id').notNull(),
  tokenHash: text('token_hash').notNull(),
  expiresAt: ts('expires_at').notNull(),
  usedAt: ts('used_at'),
  createdAt: createdAt(),
});

export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    tenantId: tenantId(),
    userId: uuid('user_id').notNull(),
    key: uuid('key').notNull(),
    method: text('method').notNull(),
    path: text('path').notNull(),
    requestHash: text('request_hash').notNull(),
    statusCode: integer('status_code'),
    response: jsonb('response'),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.userId, t.key] })],
);

export const auditLogs = pgTable('audit_logs', {
  id: id(),
  /** null: kiracıya ait olmayan platform kaydı. */
  tenantId: uuid('tenant_id'),
  actorType: text('actor_type').$type<'user' | 'platform' | 'system'>().notNull(),
  actorId: uuid('actor_id'),
  actorName: text('actor_name'),
  action: text('action').notNull(),
  entityType: text('entity_type'),
  entityId: uuid('entity_id'),
  data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
});

export const counters = pgTable(
  'counters',
  {
    tenantId: tenantId(),
    kind: text('kind').notNull(),
    businessDate: day('business_date').notNull(),
    value: integer('value').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.kind, t.businessDate] })],
);

export const sections = pgTable('sections', {
  id: id(),
  tenantId: tenantId(),
  name: text('name').notNull(),
  sort: integer('sort').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const diningTables = pgTable('dining_tables', {
  id: id(),
  tenantId: tenantId(),
  sectionId: uuid('section_id').notNull(),
  label: text('label').notNull(),
  seats: integer('seats').notNull(),
  shape: text('shape').$type<'round' | 'square' | 'rect'>().notNull().default('square'),
  x: integer('x').notNull().default(0),
  y: integer('y').notNull().default(0),
  w: integer('w').notNull().default(2),
  h: integer('h').notNull().default(2),
  needsCleaning: boolean('needs_cleaning').notNull().default(false),
  assignedStaffId: uuid('assigned_staff_id'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const menuCategories = pgTable('menu_categories', {
  id: id(),
  tenantId: tenantId(),
  name: text('name').notNull(),
  sort: integer('sort').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const products = pgTable('products', {
  id: id(),
  tenantId: tenantId(),
  categoryId: uuid('category_id').notNull(),
  name: text('name').notNull(),
  description: text('description'),
  price: money('price').notNull(),
  vatRateBp: integer('vat_rate_bp').notNull(),
  station: text('station').$type<Station>().notNull(),
  prepMin: integer('prep_min').notNull().default(10),
  tags: text('tags').array().notNull().default([]),
  soldOutOn: day('sold_out_on'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const suppliers = pgTable('suppliers', {
  id: id(),
  tenantId: tenantId(),
  name: text('name').notNull(),
  contact: text('contact'),
  phone: text('phone'),
  email: text('email'),
  leadDays: integer('lead_days').notNull().default(2),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const ingredients = pgTable('ingredients', {
  id: id(),
  tenantId: tenantId(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  unit: text('unit').$type<'kg' | 'lt' | 'adet'>().notNull(),
  onHand: qty('on_hand').notNull().default(0),
  parLevel: qty('par_level').notNull().default(0),
  unitCost: money('unit_cost').notNull().default(0),
  supplierId: uuid('supplier_id'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const recipeItems = pgTable(
  'recipe_items',
  {
    tenantId: tenantId(),
    productId: uuid('product_id').notNull(),
    ingredientId: uuid('ingredient_id').notNull(),
    qty: qty('qty').notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.productId, t.ingredientId] })],
);

export const purchaseOrders = pgTable('purchase_orders', {
  id: id(),
  tenantId: tenantId(),
  number: integer('number').notNull(),
  supplierId: uuid('supplier_id').notNull(),
  status: text('status').$type<'draft' | 'ordered' | 'received' | 'cancelled'>().notNull().default('draft'),
  expectedAt: ts('expected_at'),
  receivedAt: ts('received_at'),
  total: money('total').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const purchaseOrderItems = pgTable('purchase_order_items', {
  id: id(),
  tenantId: tenantId(),
  purchaseOrderId: uuid('purchase_order_id').notNull(),
  ingredientId: uuid('ingredient_id').notNull(),
  qty: qty('qty').notNull(),
  unitCost: money('unit_cost').notNull(),
  createdAt: createdAt(),
});

export const guests = pgTable('guests', {
  id: id(),
  tenantId: tenantId(),
  name: text('name').notNull(),
  phone: text('phone'),
  email: text('email'),
  allergies: text('allergies').array().notNull().default([]),
  tags: text('tags').array().notNull().default([]),
  notes: text('notes'),
  isVip: boolean('is_vip').notNull().default(false),
  anonymizedAt: ts('anonymized_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const reservations = pgTable('reservations', {
  id: id(),
  tenantId: tenantId(),
  guestId: uuid('guest_id'),
  guestName: text('guest_name').notNull(),
  phone: text('phone'),
  partySize: integer('party_size').notNull(),
  tableId: uuid('table_id'),
  startsAt: ts('starts_at').notNull(),
  endsAt: ts('ends_at').notNull(),
  status: text('status').$type<ReservationStatus>().notNull().default('confirmed'),
  source: text('source').$type<'phone' | 'walk_in' | 'web' | 'instagram' | 'other'>().notNull().default('phone'),
  note: text('note'),
  allergies: text('allergies').array().notNull().default([]),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const checks = pgTable('checks', {
  id: id(),
  tenantId: tenantId(),
  number: integer('number').notNull(),
  businessDate: day('business_date').notNull(),
  channel: text('channel').$type<Channel>().notNull(),
  status: text('status').$type<CheckStatus>().notNull().default('open'),
  tableId: uuid('table_id'),
  guestId: uuid('guest_id'),
  reservationId: uuid('reservation_id'),
  customerName: text('customer_name'),
  customerPhone: text('customer_phone'),
  deliveryAddress: text('delivery_address'),
  serverStaffId: uuid('server_staff_id'),
  partySize: integer('party_size').notNull().default(1),
  openedAt: ts('opened_at').notNull().defaultNow(),
  billRequestedAt: ts('bill_requested_at'),
  closedAt: ts('closed_at'),
  subtotal: money('subtotal').notNull().default(0),
  discount: money('discount').notNull().default(0),
  /** Girilen indirim; `discount` bunun ara toplamla sınırlanmış hâlidir. */
  discountRequested: money('discount_requested').notNull().default(0),
  pointsEarned: integer('points_earned').notNull().default(0),
  pointsRedeemed: integer('points_redeemed').notNull().default(0),
  /** Kullanım anındaki puan değeri (kuruş). */
  pointValue: money('point_value').notNull().default(0),
  discountReason: text('discount_reason'),
  total: money('total').notNull().default(0),
  taxTotal: money('tax_total').notNull().default(0),
  paidTotal: money('paid_total').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const waitlistEntries = pgTable('waitlist_entries', {
  id: id(),
  tenantId: tenantId(),
  guestName: text('guest_name').notNull(),
  phone: text('phone'),
  partySize: integer('party_size').notNull(),
  quotedMin: integer('quoted_min'),
  note: text('note'),
  status: text('status').$type<'waiting' | 'seated' | 'left'>().notNull().default('waiting'),
  checkId: uuid('check_id'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const orders = pgTable('orders', {
  id: id(),
  tenantId: tenantId(),
  checkId: uuid('check_id').notNull(),
  number: integer('number').notNull(),
  businessDate: day('business_date').notNull(),
  status: text('status').$type<OrderStatus>().notNull().default('new'),
  isRush: boolean('is_rush').notNull().default(false),
  note: text('note'),
  createdBy: uuid('created_by'),
  startedAt: ts('started_at'),
  readyAt: ts('ready_at'),
  servedAt: ts('served_at'),
  cancelledAt: ts('cancelled_at'),
  cancelReason: text('cancel_reason'),
  stockDeductedAt: ts('stock_deducted_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const orderItems = pgTable('order_items', {
  id: id(),
  tenantId: tenantId(),
  orderId: uuid('order_id').notNull(),
  productId: uuid('product_id').notNull(),
  name: text('name').notNull(),
  station: text('station').$type<Station>().notNull(),
  qty: integer('qty').notNull(),
  unitPrice: money('unit_price').notNull(),
  unitCost: money('unit_cost').notNull().default(0),
  vatRateBp: integer('vat_rate_bp').notNull(),
  note: text('note'),
  voidedAt: ts('voided_at'),
  voidReason: text('void_reason'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const payments = pgTable('payments', {
  id: id(),
  tenantId: tenantId(),
  checkId: uuid('check_id').notNull(),
  method: text('method').$type<PaymentMethod>().notNull(),
  amount: money('amount').notNull(),
  receivedBy: uuid('received_by'),
  voidedAt: ts('voided_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const stockMovements = pgTable('stock_movements', {
  id: id(),
  tenantId: tenantId(),
  ingredientId: uuid('ingredient_id').notNull(),
  type: text('type').$type<MovementType>().notNull(),
  qtyDelta: qty('qty_delta').notNull(),
  unitCost: money('unit_cost').notNull().default(0),
  orderId: uuid('order_id'),
  purchaseOrderId: uuid('purchase_order_id'),
  note: text('note'),
  userId: uuid('user_id'),
  createdAt: createdAt(),
});
