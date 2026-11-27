-- 0004 inventory & recipes (BOM), e-invoices, offline device event log.
-- These modules ship later (docs/ROADMAP.md) but their integrity rules are
-- fixed now so that no future code path can bypass them.

-- ---------------------------------------------------------------------------
-- Inventory: stock is a ledger. On-hand = SUM(quantity); never edited.
-- ---------------------------------------------------------------------------
CREATE TABLE ingredients (
  id                  uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id           uuid NOT NULL REFERENCES tenants (id),
  name                text NOT NULL CHECK (length(name) BETWEEN 1 AND 120 AND name !~ '[[:cntrl:]]'),
  unit                text NOT NULL CHECK (unit IN ('g', 'ml', 'pcs')),
  low_stock_threshold numeric(14, 3) CHECK (low_stock_threshold >= 0),
  is_active           boolean NOT NULL DEFAULT true,
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, name)
);
SELECT app.apply_tenant_rls('ingredients');
GRANT SELECT, INSERT, UPDATE (name, low_stock_threshold, is_active) ON ingredients TO fnb_app;

-- Recipes are versioned: editing a recipe creates a new version, so past
-- sales keep deducting what they actually used.
CREATE TABLE recipes (
  id         uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id  uuid NOT NULL,
  product_id uuid NOT NULL,
  version    integer NOT NULL CHECK (version >= 1),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, product_id, version),
  FOREIGN KEY (tenant_id, product_id) REFERENCES products (tenant_id, id),
  FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('recipes');
SELECT app.make_append_only('recipes');
GRANT SELECT, INSERT ON recipes TO fnb_app;

CREATE TABLE recipe_lines (
  tenant_id     uuid NOT NULL,
  recipe_id     uuid NOT NULL,
  ingredient_id uuid NOT NULL,
  quantity      numeric(14, 3) NOT NULL CHECK (quantity > 0 AND quantity <= 100000),
  PRIMARY KEY (tenant_id, recipe_id, ingredient_id),
  FOREIGN KEY (tenant_id, recipe_id) REFERENCES recipes (tenant_id, id),
  FOREIGN KEY (tenant_id, ingredient_id) REFERENCES ingredients (tenant_id, id)
);
SELECT app.apply_tenant_rls('recipe_lines');
SELECT app.make_append_only('recipe_lines');
GRANT SELECT, INSERT ON recipe_lines TO fnb_app;

CREATE TABLE inventory_transactions (
  id             uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id      uuid NOT NULL,
  branch_id      uuid NOT NULL,
  ingredient_id  uuid NOT NULL,
  type           text NOT NULL
                 CHECK (type IN ('purchase', 'sale', 'adjustment', 'waste', 'count', 'transfer_in', 'transfer_out')),
  quantity       numeric(14, 3) NOT NULL CHECK (quantity <> 0 AND abs(quantity) <= 10000000),
  unit_cost_vnd  bigint CHECK (unit_cost_vnd >= 0),
  reference_type text CHECK (reference_type IN ('order_item', 'purchase', 'count', 'transfer')),
  reference_id   uuid,
  reason         text CHECK (length(reason) <= 200 AND reason !~ '[[:cntrl:]]'),
  created_by     uuid,
  approved_by    uuid,
  created_at     timestamptz NOT NULL DEFAULT now(),
  -- The sign must match the movement type (no "negative purchases" to hide theft).
  CHECK (
    (type IN ('purchase', 'transfer_in') AND quantity > 0)
    OR (type IN ('sale', 'waste', 'transfer_out') AND quantity < 0)
    OR type IN ('adjustment', 'count')
  ),
  -- Manual corrections need a reason and a second person.
  CHECK (type NOT IN ('adjustment', 'waste', 'count') OR (reason IS NOT NULL AND approved_by IS NOT NULL)),
  CHECK (approved_by IS NULL OR created_by IS NULL OR approved_by <> created_by),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id),
  FOREIGN KEY (tenant_id, ingredient_id) REFERENCES ingredients (tenant_id, id),
  FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id),
  FOREIGN KEY (tenant_id, approved_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('inventory_transactions', 'branch_id');
SELECT app.make_append_only('inventory_transactions');
CREATE INDEX inventory_transactions_stock ON inventory_transactions (tenant_id, branch_id, ingredient_id);
GRANT SELECT, INSERT ON inventory_transactions TO fnb_app;

CREATE VIEW inventory_stock WITH (security_invoker = true) AS
  SELECT tenant_id, branch_id, ingredient_id, SUM(quantity) AS on_hand
    FROM inventory_transactions
   GROUP BY tenant_id, branch_id, ingredient_id;
GRANT SELECT ON inventory_stock TO fnb_app;

-- ---------------------------------------------------------------------------
-- E-invoices (Viettel S-Invoice, VNPT, MISA, FPT…)
-- ---------------------------------------------------------------------------
CREATE TABLE einvoice_configs (
  tenant_id              uuid PRIMARY KEY REFERENCES tenants (id),
  provider               text NOT NULL CHECK (provider IN ('viettel', 'vnpt', 'misa', 'fpt')),
  -- Hostname only; the worker enforces a per-provider suffix allowlist,
  -- HTTPS, no redirects and no private addresses (SSRF).
  endpoint_host          text NOT NULL CHECK (endpoint_host ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'),
  credentials_ciphertext bytea NOT NULL CHECK (octet_length(credentials_ciphertext) > 28),
  enabled                boolean NOT NULL DEFAULT false,
  updated_by             uuid,
  updated_at             timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, updated_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('einvoice_configs');
GRANT SELECT (tenant_id, provider, endpoint_host, enabled, updated_by, updated_at),
      INSERT, UPDATE (provider, endpoint_host, credentials_ciphertext, enabled, updated_by, updated_at)
  ON einvoice_configs TO fnb_app;

CREATE TABLE einvoices (
  id                  uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id           uuid NOT NULL,
  branch_id           uuid NOT NULL,
  order_id            uuid NOT NULL,
  provider            text NOT NULL CHECK (provider IN ('viettel', 'vnpt', 'misa', 'fpt')),
  status              text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'issued', 'failed', 'cancelled')),
  provider_invoice_no text CHECK (length(provider_invoice_no) <= 60),
  buyer_name          text CHECK (length(buyer_name) <= 200 AND buyer_name !~ '[[:cntrl:]<>&]'),
  buyer_tax_code      text CHECK (buyer_tax_code ~ '^[0-9]{10}(-[0-9]{3})?$'),
  buyer_address       text CHECK (length(buyer_address) <= 300 AND buyer_address !~ '[[:cntrl:]<>&]'),
  total_vnd           bigint NOT NULL CHECK (total_vnd >= 0),
  error_code          text CHECK (length(error_code) <= 60),
  issued_at           timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'issued') = (issued_at IS NOT NULL AND provider_invoice_no IS NOT NULL)),
  UNIQUE (tenant_id, order_id),
  FOREIGN KEY (tenant_id, branch_id, order_id) REFERENCES orders (tenant_id, branch_id, id)
);
SELECT app.apply_tenant_rls('einvoices', 'branch_id');
GRANT SELECT, INSERT, UPDATE (status, provider_invoice_no, error_code, issued_at) ON einvoices TO fnb_app;

-- An invoiced bill is frozen (corrections go through the provider's
-- adjustment/replacement invoice flow).
CREATE FUNCTION app.guard_invoiced_orders() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    IF EXISTS (SELECT 1 FROM public.einvoices e WHERE e.order_id = OLD.id AND e.status = 'issued')
       AND (NEW.total_vnd, NEW.discount_vnd, NEW.status) IS DISTINCT FROM (OLD.total_vnd, OLD.discount_vnd, OLD.status) THEN
      RAISE EXCEPTION 'order has an issued e-invoice' USING ERRCODE = 'FN409';
    END IF;
    RETURN NEW;
  END
  $$;
-- Runs after orders_guard (trigger names fire alphabetically).
CREATE TRIGGER orders_zz_invoiced_guard BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION app.guard_invoiced_orders();

-- ---------------------------------------------------------------------------
-- Offline-first device event log (outbox replay). Each device sends a
-- contiguous, hash-chained, signed sequence; duplicates are rejected by keys,
-- gaps and bad signatures are quarantined for review (never auto-applied).
-- ---------------------------------------------------------------------------
CREATE TABLE device_events (
  tenant_id         uuid NOT NULL,
  branch_id         uuid NOT NULL,
  device_id         uuid NOT NULL,
  event_id          uuid NOT NULL,
  device_seq        bigint NOT NULL CHECK (device_seq >= 1),
  event_type        text NOT NULL CHECK (event_type ~ '^[a-z_]+\.[a-z_]+$'),
  payload           jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object' AND pg_column_size(payload) <= 16384),
  prev_hash         bytea CHECK (octet_length(prev_hash) = 32),
  hash              bytea NOT NULL CHECK (octet_length(hash) = 32),
  signature         bytea,
  client_created_at timestamptz,
  received_at       timestamptz NOT NULL DEFAULT now(),
  status            text NOT NULL CHECK (status IN ('accepted', 'quarantined', 'rejected')),
  reason            text CHECK (length(reason) <= 60),
  PRIMARY KEY (tenant_id, event_id),
  UNIQUE (tenant_id, device_id, device_seq),
  FOREIGN KEY (tenant_id, branch_id, device_id) REFERENCES devices (tenant_id, branch_id, id)
);
SELECT app.apply_tenant_rls('device_events', 'branch_id');
SELECT app.make_append_only('device_events');
GRANT SELECT, INSERT ON device_events TO fnb_app;

-- ---------------------------------------------------------------------------
-- Platform role: provisioning & back-office jobs. Still subject to RLS
-- (it must set a tenant context) and to every append-only trigger.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname <> 'schema_migrations'
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.%I TO fnb_platform', r.relname);
  END LOOP;
END
$$;
GRANT SELECT ON inventory_stock TO fnb_platform;
