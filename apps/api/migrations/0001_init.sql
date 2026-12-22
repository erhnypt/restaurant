-- Sofra ilk şema. Rolleri (sofra_owner, sofra_app, sofra_platform) scripts/dev-db.sh kurar;
-- bu dosya sofra_owner ile çalışır. FORCE ROW LEVEL SECURITY bilinçli olarak kullanılmaz.
-- Zamanlar timestamptz(3): JS Date milisaniye taşır; mikrosaniye kalırsa keyset imleci satır atlar/tekrarlar.

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

CREATE FUNCTION app_tenant_id() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.tenant_id', true), '')::uuid
$$;

-- ───────────────────────── Platform ─────────────────────────

CREATE TABLE tenants (
  id          uuid PRIMARY KEY,
  slug        text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$'),
  name        text NOT NULL,
  timezone    text NOT NULL DEFAULT 'Europe/Istanbul',
  deleted_at  timestamptz(3),
  created_at  timestamptz(3) NOT NULL DEFAULT now(),
  updated_at  timestamptz(3) NOT NULL DEFAULT now()
);

CREATE TABLE plans (
  id             uuid PRIMARY KEY,
  code           text NOT NULL UNIQUE,
  name           text NOT NULL,
  price_monthly  bigint NOT NULL CHECK (price_monthly >= 0),
  max_users      int CHECK (max_users > 0),
  max_tables     int CHECK (max_tables > 0),
  features       text[] NOT NULL DEFAULT '{}',
  is_public      boolean NOT NULL DEFAULT true,
  sort           int NOT NULL DEFAULT 0,
  created_at     timestamptz(3) NOT NULL DEFAULT now(),
  updated_at     timestamptz(3) NOT NULL DEFAULT now()
);

CREATE TABLE platform_admins (
  id             uuid PRIMARY KEY,
  email          text NOT NULL,
  password_hash  text NOT NULL,
  name           text NOT NULL,
  is_active      boolean NOT NULL DEFAULT true,
  created_at     timestamptz(3) NOT NULL DEFAULT now(),
  updated_at     timestamptz(3) NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX platform_admins_email_key ON platform_admins (lower(email));

CREATE TABLE platform_sessions (
  id          uuid PRIMARY KEY,
  admin_id    uuid NOT NULL REFERENCES platform_admins(id) ON DELETE CASCADE,
  token_hash  text NOT NULL UNIQUE,
  expires_at  timestamptz(3) NOT NULL,
  created_at  timestamptz(3) NOT NULL DEFAULT now()
);

CREATE TABLE subscriptions (
  id                    uuid PRIMARY KEY,
  tenant_id             uuid NOT NULL UNIQUE REFERENCES tenants(id) ON DELETE CASCADE,
  plan_id               uuid NOT NULL REFERENCES plans(id),
  status                text NOT NULL CHECK (status IN ('trialing','active','past_due','read_only','suspended','cancelled')),
  is_trial              boolean NOT NULL DEFAULT false,
  paid_through          timestamptz(3) NOT NULL,
  anchor_day            int NOT NULL CHECK (anchor_day BETWEEN 1 AND 31),
  price_monthly         bigint NOT NULL CHECK (price_monthly >= 0),
  cancel_at_period_end  boolean NOT NULL DEFAULT false,
  manual_suspended_at   timestamptz(3),
  suspend_reason        text,
  created_at            timestamptz(3) NOT NULL DEFAULT now(),
  updated_at            timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);

CREATE SEQUENCE invoice_number_seq;

CREATE TABLE invoices (
  id                   uuid PRIMARY KEY,
  tenant_id            uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  subscription_id      uuid NOT NULL,
  number               text NOT NULL UNIQUE,
  status               text NOT NULL DEFAULT 'open' CHECK (status IN ('open','paid','void')),
  plan_name            text NOT NULL,
  net                  bigint NOT NULL CHECK (net >= 0),
  vat                  bigint NOT NULL CHECK (vat >= 0),
  total                bigint NOT NULL CHECK (total >= 0),
  period_start         timestamptz(3) NOT NULL,
  period_end           timestamptz(3) NOT NULL,
  due_at               timestamptz(3) NOT NULL,
  paid_at              timestamptz(3),
  external_invoice_no  text,
  created_at           timestamptz(3) NOT NULL DEFAULT now(),
  updated_at           timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, subscription_id) REFERENCES subscriptions (tenant_id, id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX invoices_one_open ON invoices (subscription_id) WHERE status = 'open';
CREATE INDEX invoices_tenant_created ON invoices (tenant_id, created_at DESC);

CREATE TABLE billing_payments (
  id                    uuid PRIMARY KEY,
  tenant_id             uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  invoice_id            uuid NOT NULL,
  provider              text NOT NULL,
  provider_ref          text,
  method                text NOT NULL CHECK (method IN ('bank_transfer','cash','card_manual','other')),
  amount                bigint NOT NULL CHECK (amount > 0),
  paid_at               timestamptz(3) NOT NULL,
  reference             text,
  note                  text,
  recorded_by_admin_id  uuid REFERENCES platform_admins(id) ON DELETE SET NULL,
  created_at            timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (provider, provider_ref),
  FOREIGN KEY (tenant_id, invoice_id) REFERENCES invoices (tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE tenant_settings (
  tenant_id                uuid PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  address                  text,
  phone                    text,
  email                    text,
  tax_office               text,
  tax_no                   text,
  day_start_hour           int NOT NULL DEFAULT 5 CHECK (day_start_hour BETWEEN 0 AND 12),
  ticket_target_min        int NOT NULL DEFAULT 15,
  table_turn_min           int NOT NULL DEFAULT 90,
  covers_goal              int NOT NULL DEFAULT 100,
  default_reservation_min  int NOT NULL DEFAULT 120,
  default_vat_bp           int NOT NULL DEFAULT 1000,
  opening_hours            jsonb NOT NULL DEFAULT '{}',
  notification_prefs       jsonb NOT NULL DEFAULT '{}',
  created_at               timestamptz(3) NOT NULL DEFAULT now(),
  updated_at               timestamptz(3) NOT NULL DEFAULT now()
);

-- ───────────────────────── Personel (users'tan önce) ─────────────────────────

CREATE TABLE staff_members (
  id            uuid PRIMARY KEY,
  tenant_id     uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name          text NOT NULL,
  department    text NOT NULL CHECK (department IN ('kitchen','service','bar','management')),
  title         text,
  phone         text,
  hourly_wage   bigint NOT NULL DEFAULT 0 CHECK (hourly_wage >= 0),
  weekly_hours  int NOT NULL DEFAULT 45,
  color         text NOT NULL DEFAULT 'plum' CHECK (color IN ('plum','blue','green','amber','red','teal','slate','rose')),
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz(3) NOT NULL DEFAULT now(),
  updated_at    timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);

CREATE TABLE shifts (
  id          uuid PRIMARY KEY,
  tenant_id   uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  staff_id    uuid NOT NULL,
  starts_at   timestamptz(3) NOT NULL,
  ends_at     timestamptz(3) NOT NULL,
  break_min   int NOT NULL DEFAULT 0 CHECK (break_min >= 0),
  note        text,
  created_at  timestamptz(3) NOT NULL DEFAULT now(),
  updated_at  timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CHECK (ends_at > starts_at),
  FOREIGN KEY (tenant_id, staff_id) REFERENCES staff_members (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT shifts_no_overlap EXCLUDE USING gist
    (tenant_id WITH =, staff_id WITH =, tstzrange(starts_at, ends_at) WITH &&)
);
CREATE INDEX shifts_tenant_start ON shifts (tenant_id, starts_at);

-- ───────────────────────── Kimlik ─────────────────────────

CREATE TABLE users (
  id                    uuid PRIMARY KEY,
  tenant_id             uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  email                 text NOT NULL,
  password_hash         text NOT NULL,
  name                  text NOT NULL,
  role                  text NOT NULL CHECK (role IN ('owner','manager','cashier','waiter','kitchen')),
  is_active             boolean NOT NULL DEFAULT true,
  must_change_password  boolean NOT NULL DEFAULT false,
  staff_id              uuid,
  last_login_at         timestamptz(3),
  created_at            timestamptz(3) NOT NULL DEFAULT now(),
  updated_at            timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, staff_id) REFERENCES staff_members (tenant_id, id) ON DELETE SET NULL (staff_id)
);
CREATE UNIQUE INDEX users_tenant_email_key ON users (tenant_id, lower(email));

CREATE TABLE refresh_tokens (
  id           uuid PRIMARY KEY,
  tenant_id    uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL,
  family_id    uuid NOT NULL,
  token_hash   text NOT NULL UNIQUE,
  client       text NOT NULL CHECK (client IN ('web','android')),
  device_name  text,
  expires_at   timestamptz(3) NOT NULL,
  rotated_at   timestamptz(3),
  revoked_at   timestamptz(3),
  created_at   timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE
);
CREATE INDEX refresh_tokens_family ON refresh_tokens (tenant_id, family_id);
CREATE INDEX refresh_tokens_user ON refresh_tokens (tenant_id, user_id);

CREATE TABLE password_reset_tokens (
  id          uuid PRIMARY KEY,
  tenant_id   uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL,
  token_hash  text NOT NULL UNIQUE,
  expires_at  timestamptz(3) NOT NULL,
  used_at     timestamptz(3),
  created_at  timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE idempotency_keys (
  tenant_id     uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id       uuid NOT NULL,
  key           uuid NOT NULL,
  method        text NOT NULL,
  path          text NOT NULL,
  request_hash  text NOT NULL,
  status_code   int,
  response      jsonb,
  created_at    timestamptz(3) NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, user_id, key),
  FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE
);
CREATE INDEX idempotency_keys_created ON idempotency_keys (created_at);

-- tenant_id NULL: kiracıya ait olmayan platform kaydı (plan değişikliği, admin girişi); sofra_app göremez ve yazamaz.
CREATE TABLE audit_logs (
  id           uuid PRIMARY KEY,
  tenant_id    uuid REFERENCES tenants(id) ON DELETE CASCADE,
  actor_type   text NOT NULL CHECK (actor_type IN ('user','platform','system')),
  actor_id     uuid,
  actor_name   text,
  action       text NOT NULL,
  entity_type  text,
  entity_id    uuid,
  data         jsonb NOT NULL DEFAULT '{}',
  created_at   timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CHECK (tenant_id IS NOT NULL OR actor_type <> 'user')
);
CREATE INDEX audit_logs_tenant_created ON audit_logs (tenant_id, created_at DESC);

CREATE TABLE counters (
  tenant_id      uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  kind           text NOT NULL,
  business_date  date NOT NULL,
  value          int NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, kind, business_date)
);

-- ───────────────────────── Salon ─────────────────────────

CREATE TABLE sections (
  id          uuid PRIMARY KEY,
  tenant_id   uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name        text NOT NULL,
  sort        int NOT NULL DEFAULT 0,
  created_at  timestamptz(3) NOT NULL DEFAULT now(),
  updated_at  timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);

CREATE TABLE dining_tables (
  id                 uuid PRIMARY KEY,
  tenant_id          uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  section_id         uuid NOT NULL,
  label              text NOT NULL,
  seats              int NOT NULL CHECK (seats > 0),
  shape              text NOT NULL DEFAULT 'square' CHECK (shape IN ('round','square','rect')),
  x                  int NOT NULL DEFAULT 0,
  y                  int NOT NULL DEFAULT 0,
  w                  int NOT NULL DEFAULT 2,
  h                  int NOT NULL DEFAULT 2,
  needs_cleaning     boolean NOT NULL DEFAULT false,
  assigned_staff_id  uuid,
  is_active          boolean NOT NULL DEFAULT true,
  created_at         timestamptz(3) NOT NULL DEFAULT now(),
  updated_at         timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, section_id) REFERENCES sections (tenant_id, id),
  FOREIGN KEY (tenant_id, assigned_staff_id) REFERENCES staff_members (tenant_id, id) ON DELETE SET NULL (assigned_staff_id)
);
CREATE UNIQUE INDEX dining_tables_label_key ON dining_tables (tenant_id, label) WHERE is_active;

-- ───────────────────────── Menü ─────────────────────────

CREATE TABLE menu_categories (
  id          uuid PRIMARY KEY,
  tenant_id   uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name        text NOT NULL,
  sort        int NOT NULL DEFAULT 0,
  created_at  timestamptz(3) NOT NULL DEFAULT now(),
  updated_at  timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);

CREATE TABLE products (
  id           uuid PRIMARY KEY,
  tenant_id    uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  category_id  uuid NOT NULL,
  name         text NOT NULL,
  description  text,
  price        bigint NOT NULL CHECK (price >= 0),
  vat_rate_bp  int NOT NULL CHECK (vat_rate_bp BETWEEN 0 AND 10000),
  station      text NOT NULL CHECK (station IN ('hot','cold','grill','oven','bar','dessert')),
  prep_min     int NOT NULL DEFAULT 10,
  tags         text[] NOT NULL DEFAULT '{}',
  sold_out_on  date,
  is_active    boolean NOT NULL DEFAULT true,
  created_at   timestamptz(3) NOT NULL DEFAULT now(),
  updated_at   timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, category_id) REFERENCES menu_categories (tenant_id, id)
);

-- ───────────────────────── Stok ─────────────────────────

CREATE TABLE suppliers (
  id          uuid PRIMARY KEY,
  tenant_id   uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name        text NOT NULL,
  contact     text,
  phone       text,
  email       text,
  lead_days   int NOT NULL DEFAULT 2,
  created_at  timestamptz(3) NOT NULL DEFAULT now(),
  updated_at  timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);

CREATE TABLE ingredients (
  id           uuid PRIMARY KEY,
  tenant_id    uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name         text NOT NULL,
  category     text NOT NULL,
  unit         text NOT NULL CHECK (unit IN ('kg','lt','adet')),
  on_hand      numeric(12,3) NOT NULL DEFAULT 0,
  par_level    numeric(12,3) NOT NULL DEFAULT 0,
  unit_cost    bigint NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  supplier_id  uuid,
  is_active    boolean NOT NULL DEFAULT true,
  created_at   timestamptz(3) NOT NULL DEFAULT now(),
  updated_at   timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, supplier_id) REFERENCES suppliers (tenant_id, id) ON DELETE SET NULL (supplier_id)
);

CREATE TABLE recipe_items (
  tenant_id      uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  product_id     uuid NOT NULL,
  ingredient_id  uuid NOT NULL,
  qty            numeric(12,3) NOT NULL CHECK (qty > 0),
  created_at     timestamptz(3) NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, product_id, ingredient_id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES products (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, ingredient_id) REFERENCES ingredients (tenant_id, id)
);

CREATE TABLE purchase_orders (
  id           uuid PRIMARY KEY,
  tenant_id    uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  number       int NOT NULL,
  supplier_id  uuid NOT NULL,
  status       text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','ordered','received','cancelled')),
  expected_at  timestamptz(3),
  received_at  timestamptz(3),
  total        bigint NOT NULL DEFAULT 0,
  created_at   timestamptz(3) NOT NULL DEFAULT now(),
  updated_at   timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, number),
  FOREIGN KEY (tenant_id, supplier_id) REFERENCES suppliers (tenant_id, id)
);

CREATE TABLE purchase_order_items (
  id                 uuid PRIMARY KEY,
  tenant_id          uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  purchase_order_id  uuid NOT NULL,
  ingredient_id      uuid NOT NULL,
  qty                numeric(12,3) NOT NULL CHECK (qty > 0),
  unit_cost          bigint NOT NULL CHECK (unit_cost >= 0),
  created_at         timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, purchase_order_id) REFERENCES purchase_orders (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, ingredient_id) REFERENCES ingredients (tenant_id, id)
);
CREATE INDEX purchase_order_items_order ON purchase_order_items (tenant_id, purchase_order_id);

-- ───────────────────────── Misafir, rezervasyon, bekleme ─────────────────────────

CREATE TABLE guests (
  id             uuid PRIMARY KEY,
  tenant_id      uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name           text NOT NULL,
  phone          text,
  email          text,
  allergies      text[] NOT NULL DEFAULT '{}',
  tags           text[] NOT NULL DEFAULT '{}',
  notes          text,
  is_vip         boolean NOT NULL DEFAULT false,
  anonymized_at  timestamptz(3),
  created_at     timestamptz(3) NOT NULL DEFAULT now(),
  updated_at     timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);
CREATE UNIQUE INDEX guests_phone_key ON guests (tenant_id, phone) WHERE phone IS NOT NULL;

CREATE TABLE reservations (
  id          uuid PRIMARY KEY,
  tenant_id   uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  guest_id    uuid,
  guest_name  text NOT NULL,
  phone       text,
  party_size  int NOT NULL CHECK (party_size > 0),
  table_id    uuid,
  starts_at   timestamptz(3) NOT NULL,
  ends_at     timestamptz(3) NOT NULL,
  status      text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('pending','confirmed','seated','completed','no_show','cancelled')),
  source      text NOT NULL DEFAULT 'phone' CHECK (source IN ('phone','walk_in','web','instagram','other')),
  note        text,
  allergies   text[] NOT NULL DEFAULT '{}',
  created_at  timestamptz(3) NOT NULL DEFAULT now(),
  updated_at  timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CHECK (ends_at > starts_at),
  FOREIGN KEY (tenant_id, guest_id) REFERENCES guests (tenant_id, id) ON DELETE SET NULL (guest_id),
  FOREIGN KEY (tenant_id, table_id) REFERENCES dining_tables (tenant_id, id) ON DELETE SET NULL (table_id),
  CONSTRAINT reservations_no_overlap EXCLUDE USING gist
    (tenant_id WITH =, table_id WITH =, tstzrange(starts_at, ends_at) WITH &&)
    WHERE (table_id IS NOT NULL AND status IN ('pending','confirmed','seated'))
);
CREATE INDEX reservations_tenant_start ON reservations (tenant_id, starts_at);
CREATE INDEX reservations_tenant_guest ON reservations (tenant_id, guest_id) WHERE guest_id IS NOT NULL;

-- ───────────────────────── Adisyon ve sipariş ─────────────────────────

CREATE TABLE checks (
  id                 uuid PRIMARY KEY,
  tenant_id          uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  number             int NOT NULL,
  business_date      date NOT NULL,
  channel            text NOT NULL CHECK (channel IN ('dine_in','takeaway','delivery')),
  status             text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed','void')),
  table_id           uuid,
  guest_id           uuid,
  reservation_id     uuid,
  customer_name      text,
  customer_phone     text,
  delivery_address   text,
  server_staff_id    uuid,
  party_size         int NOT NULL DEFAULT 1 CHECK (party_size > 0),
  opened_at          timestamptz(3) NOT NULL DEFAULT now(),
  bill_requested_at  timestamptz(3),
  closed_at          timestamptz(3),
  subtotal           bigint NOT NULL DEFAULT 0,
  discount           bigint NOT NULL DEFAULT 0,
  discount_reason    text,
  total              bigint NOT NULL DEFAULT 0,
  tax_total          bigint NOT NULL DEFAULT 0,
  paid_total         bigint NOT NULL DEFAULT 0,
  created_at         timestamptz(3) NOT NULL DEFAULT now(),
  updated_at         timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, business_date, number),
  FOREIGN KEY (tenant_id, table_id) REFERENCES dining_tables (tenant_id, id) ON DELETE SET NULL (table_id),
  FOREIGN KEY (tenant_id, guest_id) REFERENCES guests (tenant_id, id) ON DELETE SET NULL (guest_id),
  FOREIGN KEY (tenant_id, reservation_id) REFERENCES reservations (tenant_id, id) ON DELETE SET NULL (reservation_id),
  FOREIGN KEY (tenant_id, server_staff_id) REFERENCES staff_members (tenant_id, id) ON DELETE SET NULL (server_staff_id)
);
CREATE UNIQUE INDEX checks_one_open_per_table ON checks (tenant_id, table_id) WHERE status = 'open';
CREATE INDEX checks_tenant_date ON checks (tenant_id, business_date);
CREATE INDEX checks_tenant_status ON checks (tenant_id, status);
CREATE INDEX checks_tenant_guest ON checks (tenant_id, guest_id) WHERE guest_id IS NOT NULL;

CREATE TABLE waitlist_entries (
  id          uuid PRIMARY KEY,
  tenant_id   uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  guest_name  text NOT NULL,
  phone       text,
  party_size  int NOT NULL CHECK (party_size > 0),
  quoted_min  int,
  note        text,
  status      text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','seated','left')),
  check_id    uuid,
  created_at  timestamptz(3) NOT NULL DEFAULT now(),
  updated_at  timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, check_id) REFERENCES checks (tenant_id, id) ON DELETE SET NULL (check_id)
);

CREATE TABLE orders (
  id                 uuid PRIMARY KEY,
  tenant_id          uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  check_id           uuid NOT NULL,
  number             int NOT NULL,
  business_date      date NOT NULL,
  status             text NOT NULL DEFAULT 'new' CHECK (status IN ('new','preparing','ready','served','cancelled')),
  is_rush            boolean NOT NULL DEFAULT false,
  note               text,
  created_by         uuid,
  started_at         timestamptz(3),
  ready_at           timestamptz(3),
  served_at          timestamptz(3),
  cancelled_at       timestamptz(3),
  cancel_reason      text,
  stock_deducted_at  timestamptz(3),
  created_at         timestamptz(3) NOT NULL DEFAULT now(),
  updated_at         timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, business_date, number),
  FOREIGN KEY (tenant_id, check_id) REFERENCES checks (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id) ON DELETE SET NULL (created_by)
);
CREATE INDEX orders_tenant_status ON orders (tenant_id, status, created_at);
CREATE INDEX orders_tenant_check ON orders (tenant_id, check_id);

CREATE TABLE order_items (
  id           uuid PRIMARY KEY,
  tenant_id    uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  order_id     uuid NOT NULL,
  product_id   uuid NOT NULL,
  name         text NOT NULL,
  station      text NOT NULL CHECK (station IN ('hot','cold','grill','oven','bar','dessert')),
  qty          int NOT NULL CHECK (qty > 0),
  unit_price   bigint NOT NULL CHECK (unit_price >= 0),
  unit_cost    bigint NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  vat_rate_bp  int NOT NULL,
  note         text,
  voided_at    timestamptz(3),
  void_reason  text,
  created_at   timestamptz(3) NOT NULL DEFAULT now(),
  updated_at   timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, order_id) REFERENCES orders (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, product_id) REFERENCES products (tenant_id, id)
);
CREATE INDEX order_items_tenant_product ON order_items (tenant_id, product_id);
CREATE INDEX order_items_tenant_order ON order_items (tenant_id, order_id);

CREATE TABLE payments (
  id           uuid PRIMARY KEY,
  tenant_id    uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  check_id     uuid NOT NULL,
  method       text NOT NULL CHECK (method IN ('cash','card','meal_card','transfer')),
  amount       bigint NOT NULL CHECK (amount > 0),
  received_by  uuid,
  voided_at    timestamptz(3),
  created_at   timestamptz(3) NOT NULL DEFAULT now(),
  updated_at   timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, check_id) REFERENCES checks (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, received_by) REFERENCES users (tenant_id, id) ON DELETE SET NULL (received_by)
);
CREATE INDEX payments_tenant_check ON payments (tenant_id, check_id);

CREATE TABLE stock_movements (
  id                 uuid PRIMARY KEY,
  tenant_id          uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  ingredient_id      uuid NOT NULL,
  type               text NOT NULL CHECK (type IN ('sale','sale_reversal','purchase','count','waste')),
  qty_delta          numeric(12,3) NOT NULL,
  unit_cost          bigint NOT NULL DEFAULT 0,
  order_id           uuid,
  purchase_order_id  uuid,
  note               text,
  user_id            uuid,
  created_at         timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, ingredient_id) REFERENCES ingredients (tenant_id, id),
  FOREIGN KEY (tenant_id, order_id) REFERENCES orders (tenant_id, id) ON DELETE SET NULL (order_id),
  FOREIGN KEY (tenant_id, purchase_order_id) REFERENCES purchase_orders (tenant_id, id) ON DELETE SET NULL (purchase_order_id),
  FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE SET NULL (user_id)
);
CREATE INDEX stock_movements_ingredient ON stock_movements (tenant_id, ingredient_id, created_at);
CREATE INDEX stock_movements_tenant_created ON stock_movements (tenant_id, created_at);

-- ───────────────────────── updated_at ─────────────────────────

DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT c.table_name FROM information_schema.columns c
           WHERE c.table_schema = 'public' AND c.column_name = 'updated_at'
  LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t || '_updated_at', t);
  END LOOP;
END $$;

-- ───────────────────────── Yetkiler ve RLS ─────────────────────────

GRANT USAGE ON SCHEMA public TO sofra_app, sofra_platform;

-- sofra_app: kiracı tabloları
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'tenant_settings','staff_members','shifts','users','refresh_tokens','password_reset_tokens','idempotency_keys',
    'counters','sections','dining_tables','menu_categories','products','recipe_items','suppliers','ingredients',
    'purchase_orders','purchase_order_items','guests','reservations','checks','waitlist_entries','orders',
    'order_items','payments'
  ] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO sofra_app', t);
  END LOOP;
END $$;
GRANT SELECT, INSERT ON audit_logs, stock_movements TO sofra_app;
GRANT SELECT ON tenants, plans, subscriptions, invoices, billing_payments TO sofra_app;
GRANT UPDATE (name, updated_at) ON tenants TO sofra_app;

-- sofra_platform: yalnızca platform işleri. Misafir/adisyon/sipariş/stok/personel tablolarına GRANT YOK.
GRANT SELECT, INSERT, UPDATE, DELETE ON
  tenants, tenant_settings, plans, subscriptions, invoices, billing_payments, users, refresh_tokens,
  password_reset_tokens, platform_admins, platform_sessions
  TO sofra_platform;
GRANT SELECT, INSERT ON audit_logs TO sofra_platform;
GRANT USAGE ON SEQUENCE invoice_number_seq TO sofra_platform;

-- tenant_id taşıyan her tabloda RLS + uygulama politikası
DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT c.table_name FROM information_schema.columns c
           JOIN information_schema.tables tb USING (table_schema, table_name)
           WHERE c.table_schema = 'public' AND c.column_name = 'tenant_id' AND tb.table_type = 'BASE TABLE'
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I TO sofra_app USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id())', t);
  END LOOP;
END $$;

ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON tenants TO sofra_app USING (id = app_tenant_id()) WITH CHECK (id = app_tenant_id());

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'tenants','tenant_settings','subscriptions','invoices','billing_payments','users','refresh_tokens',
    'password_reset_tokens','audit_logs'
  ] LOOP
    EXECUTE format('CREATE POLICY platform_all ON %I TO sofra_platform USING (true) WITH CHECK (true)', t);
  END LOOP;
END $$;

-- Slug çözümleme: sofra_app kiracıları listeleyemez.
CREATE FUNCTION resolve_tenant(p_slug text)
RETURNS TABLE (
  id uuid, slug text, name text, timezone text,
  paid_through timestamptz, is_trial boolean, cancel_at_period_end boolean, manual_suspended_at timestamptz,
  plan_code text, plan_name text, features text[], max_users int, max_tables int, price_monthly bigint
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT t.id, t.slug, t.name, t.timezone,
         s.paid_through, s.is_trial, s.cancel_at_period_end, s.manual_suspended_at,
         p.code, p.name, p.features, p.max_users, p.max_tables, s.price_monthly
  FROM public.tenants t
  JOIN public.subscriptions s ON s.tenant_id = t.id
  JOIN public.plans p ON p.id = s.plan_id
  WHERE t.slug = p_slug AND t.deleted_at IS NULL
$$;
REVOKE ALL ON FUNCTION resolve_tenant(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_tenant(text) TO sofra_app, sofra_platform;

-- ───────────────────────── Başlangıç planları (örnek fiyatlar, KDV hariç) ─────────────────────────

INSERT INTO plans (id, code, name, price_monthly, max_users, max_tables, features, sort) VALUES
  ('01900000-0000-7000-8000-000000000001', 'starter', 'Başlangıç',   99000,  5,   15,   '{}', 1),
  ('01900000-0000-7000-8000-000000000002', 'pro',     'Profesyonel', 199000, 15,  40,   '{inventory,staff}', 2),
  ('01900000-0000-7000-8000-000000000003', 'business','İşletme',     399000, NULL,NULL, '{inventory,staff,reports_advanced}', 3);
