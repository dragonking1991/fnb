-- 0002 floor plan, menu and orders. Money is integer VND (bigint) and is
-- computed by the database from catalog prices: clients never send prices.

-- ---------------------------------------------------------------------------
-- Floor plan
-- ---------------------------------------------------------------------------
CREATE TABLE areas (
  id         uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id  uuid NOT NULL,
  branch_id  uuid NOT NULL,
  name       text NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  sort_order integer NOT NULL DEFAULT 0,
  UNIQUE (tenant_id, branch_id, id),
  UNIQUE (tenant_id, branch_id, name),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id)
);
SELECT app.apply_tenant_rls('areas', 'branch_id');
GRANT SELECT, INSERT, UPDATE (name, sort_order) ON areas TO fnb_app;

CREATE TABLE dining_tables (
  id            uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id     uuid NOT NULL,
  branch_id     uuid NOT NULL,
  area_id       uuid,
  name          text NOT NULL CHECK (length(name) BETWEEN 1 AND 40 AND name !~ '[[:cntrl:]]'),
  seats         integer NOT NULL DEFAULT 4 CHECK (seats BETWEEN 1 AND 100),
  status        text NOT NULL DEFAULT 'available'
                CHECK (status IN ('available', 'occupied', 'awaiting_payment', 'reserved')),
  sort_order    integer NOT NULL DEFAULT 0,
  is_active     boolean NOT NULL DEFAULT true,
  -- SHA-256 of the table's QR capability token (>= 128-bit random, rotatable).
  qr_token_hash bytea UNIQUE CHECK (octet_length(qr_token_hash) = 32),
  qr_rotated_at timestamptz,
  UNIQUE (tenant_id, branch_id, id),
  UNIQUE (tenant_id, branch_id, name),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id),
  FOREIGN KEY (tenant_id, branch_id, area_id) REFERENCES areas (tenant_id, branch_id, id)
);
SELECT app.apply_tenant_rls('dining_tables', 'branch_id');
CREATE POLICY lookup_read ON dining_tables FOR SELECT TO fnb_lookup USING (true);
GRANT SELECT ON dining_tables TO fnb_lookup;
GRANT SELECT, INSERT, UPDATE (area_id, name, seats, status, sort_order, is_active, qr_token_hash, qr_rotated_at)
  ON dining_tables TO fnb_app;

-- A guest can only order onto a table a staff member has opened.
CREATE TABLE table_sessions (
  id        uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  table_id  uuid NOT NULL,
  status    text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  opened_by uuid NOT NULL,
  opened_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  CHECK ((status = 'open') = (closed_at IS NULL)),
  UNIQUE (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, branch_id, table_id) REFERENCES dining_tables (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, opened_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('table_sessions', 'branch_id');
CREATE UNIQUE INDEX table_sessions_one_open ON table_sessions (tenant_id, table_id) WHERE status = 'open';
GRANT SELECT, INSERT, UPDATE (status, closed_at) ON table_sessions TO fnb_app;

-- ---------------------------------------------------------------------------
-- Menu
-- ---------------------------------------------------------------------------
CREATE TABLE menu_categories (
  id         uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id  uuid NOT NULL REFERENCES tenants (id),
  name       text NOT NULL CHECK (length(name) BETWEEN 1 AND 60 AND name !~ '[[:cntrl:]]'),
  sort_order integer NOT NULL DEFAULT 0,
  is_active  boolean NOT NULL DEFAULT true,
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, name)
);
SELECT app.apply_tenant_rls('menu_categories');
GRANT SELECT, INSERT, UPDATE (name, sort_order, is_active) ON menu_categories TO fnb_app;

CREATE TABLE products (
  id           uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id    uuid NOT NULL,
  category_id  uuid NOT NULL,
  name         text NOT NULL CHECK (length(name) BETWEEN 1 AND 120 AND name !~ '[[:cntrl:]]'),
  price_vnd    bigint NOT NULL CHECK (price_vnd BETWEEN 0 AND 1000000000),
  is_available boolean NOT NULL DEFAULT true,
  is_active    boolean NOT NULL DEFAULT true,
  sort_order   integer NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, category_id) REFERENCES menu_categories (tenant_id, id)
);
SELECT app.apply_tenant_rls('products');
GRANT SELECT, INSERT, UPDATE (category_id, name, price_vnd, is_available, is_active, sort_order)
  ON products TO fnb_app;

CREATE TABLE modifiers (
  id           uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id    uuid NOT NULL REFERENCES tenants (id),
  name         text NOT NULL CHECK (length(name) BETWEEN 1 AND 60 AND name !~ '[[:cntrl:]]'),
  price_vnd    bigint NOT NULL DEFAULT 0 CHECK (price_vnd BETWEEN 0 AND 100000000),
  is_available boolean NOT NULL DEFAULT true,
  UNIQUE (tenant_id, id)
);
SELECT app.apply_tenant_rls('modifiers');
GRANT SELECT, INSERT, UPDATE (name, price_vnd, is_available) ON modifiers TO fnb_app;

CREATE TABLE product_modifiers (
  tenant_id   uuid NOT NULL,
  product_id  uuid NOT NULL,
  modifier_id uuid NOT NULL,
  PRIMARY KEY (tenant_id, product_id, modifier_id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES products (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, modifier_id) REFERENCES modifiers (tenant_id, id) ON DELETE CASCADE
);
SELECT app.apply_tenant_rls('product_modifiers');
GRANT SELECT, INSERT, DELETE ON product_modifiers TO fnb_app;

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------
CREATE TABLE order_counters (
  tenant_id  uuid NOT NULL,
  branch_id  uuid NOT NULL,
  day        date NOT NULL,
  last_value integer NOT NULL CHECK (last_value >= 1),
  PRIMARY KEY (tenant_id, branch_id, day),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id)
);
SELECT app.apply_tenant_rls('order_counters', 'branch_id');
GRANT SELECT, INSERT, UPDATE (last_value) ON order_counters TO fnb_app;

CREATE TABLE orders (
  id               uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id        uuid NOT NULL,
  branch_id        uuid NOT NULL,
  code             text NOT NULL CHECK (code ~ '^[A-Z0-9-]{4,24}$'),
  source           text NOT NULL CHECK (source IN ('pos', 'waiter', 'qr')),
  table_id         uuid,
  table_session_id uuid,
  shift_id         uuid,
  status           text NOT NULL DEFAULT 'open'
                   CHECK (status IN ('open', 'pending_confirmation', 'awaiting_payment', 'paid', 'cancelled')),
  subtotal_vnd     bigint NOT NULL DEFAULT 0 CHECK (subtotal_vnd >= 0),
  discount_vnd     bigint NOT NULL DEFAULT 0 CHECK (discount_vnd >= 0),
  tax_vnd          bigint NOT NULL DEFAULT 0 CHECK (tax_vnd >= 0),
  total_vnd        bigint NOT NULL DEFAULT 0,
  paid_vnd         bigint NOT NULL DEFAULT 0,
  version          integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_by       uuid,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  closed_at        timestamptz,
  CHECK (discount_vnd <= subtotal_vnd),
  CHECK (total_vnd = subtotal_vnd - discount_vnd + tax_vnd),
  CHECK (paid_vnd >= 0 AND paid_vnd <= total_vnd),
  CHECK (status <> 'paid' OR paid_vnd = total_vnd),
  UNIQUE (tenant_id, branch_id, id),
  UNIQUE (tenant_id, branch_id, code),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id),
  FOREIGN KEY (tenant_id, branch_id, table_id) REFERENCES dining_tables (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, branch_id, table_session_id) REFERENCES table_sessions (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('orders', 'branch_id');
CREATE INDEX orders_branch_status ON orders (tenant_id, branch_id, status, created_at DESC);
-- Money columns are derived by triggers; the API can only change workflow fields.
GRANT SELECT, INSERT, UPDATE (status, table_id, table_session_id, shift_id, discount_vnd, updated_at)
  ON orders TO fnb_app;

CREATE TABLE order_items (
  id               uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id        uuid NOT NULL,
  branch_id        uuid NOT NULL,
  order_id         uuid NOT NULL,
  product_id       uuid NOT NULL,
  name_snapshot    text NOT NULL CHECK (length(name_snapshot) BETWEEN 1 AND 120),
  unit_price_vnd   bigint NOT NULL CHECK (unit_price_vnd BETWEEN 0 AND 1000000000),
  quantity         integer NOT NULL CHECK (quantity BETWEEN 1 AND 999),
  -- No control characters: notes are printed on ESC/POS printers.
  note             text CHECK (length(note) <= 140 AND note !~ '[[:cntrl:]]'),
  kitchen_status   text NOT NULL DEFAULT 'pending'
                   CHECK (kitchen_status IN ('pending', 'preparing', 'ready', 'served', 'voided')),
  created_by       uuid,
  created_at       timestamptz NOT NULL DEFAULT now(),
  voided_at        timestamptz,
  voided_by        uuid,
  void_reason      text CHECK (length(void_reason) <= 200 AND void_reason !~ '[[:cntrl:]]'),
  void_approved_by uuid,
  CHECK (kitchen_status <> 'voided' OR (voided_at IS NOT NULL AND voided_by IS NOT NULL AND void_reason IS NOT NULL)),
  CHECK (void_approved_by IS NULL OR void_approved_by <> voided_by),
  UNIQUE (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, branch_id, order_id) REFERENCES orders (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES products (tenant_id, id),
  FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id),
  FOREIGN KEY (tenant_id, voided_by) REFERENCES users (tenant_id, id),
  FOREIGN KEY (tenant_id, void_approved_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('order_items', 'branch_id');
CREATE INDEX order_items_order ON order_items (tenant_id, order_id);
GRANT SELECT, INSERT, UPDATE (kitchen_status, voided_at, voided_by, void_reason, void_approved_by)
  ON order_items TO fnb_app;

CREATE TABLE order_item_modifiers (
  id             uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id      uuid NOT NULL,
  branch_id      uuid NOT NULL,
  order_item_id  uuid NOT NULL,
  modifier_id    uuid NOT NULL,
  name_snapshot  text NOT NULL CHECK (length(name_snapshot) BETWEEN 1 AND 60),
  price_vnd      bigint NOT NULL CHECK (price_vnd BETWEEN 0 AND 100000000),
  quantity       integer NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 20),
  FOREIGN KEY (tenant_id, branch_id, order_item_id) REFERENCES order_items (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, modifier_id) REFERENCES modifiers (tenant_id, id)
);
SELECT app.apply_tenant_rls('order_item_modifiers', 'branch_id');
GRANT SELECT, INSERT ON order_item_modifiers TO fnb_app;

-- QR capability token → table (pre-context lookup for the public order page).
CREATE FUNCTION app.resolve_qr_token(p_token_hash bytea)
  RETURNS TABLE (tenant_id uuid, branch_id uuid, table_id uuid, table_name text, branch_name text, tenant_status text)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = ''
  AS $$
    SELECT dt.tenant_id, dt.branch_id, dt.id, dt.name, b.name, t.status
      FROM public.dining_tables dt
      JOIN public.branches b ON b.tenant_id = dt.tenant_id AND b.id = dt.branch_id
      JOIN public.tenants t ON t.id = dt.tenant_id
     WHERE dt.qr_token_hash = p_token_hash AND dt.is_active AND b.is_active
  $$;
SELECT app.publish_lookup('app.resolve_qr_token(bytea)');
