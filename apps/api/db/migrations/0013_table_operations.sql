-- 0013 table operations: approved voids and discounts, split / merge / transfer.
--
-- Voids and discounts are the classic counter fraud ("void after the guest
-- paid cash"), so both need a second person and leave a trail the API cannot
-- skip:
--   * a voided line must name its approver (who differs from the requester,
--     0002 CHECK);
--   * orders.discount_vnd changes only together with an order_discounts row
--     written in the same transaction; a discount above zero names its
--     approver.
-- Splitting a bill moves whole lines between two unpaid rounds of the same
-- table: lines are never re-inserted (0009 would re-price them from today's
-- menu), and nothing but the round changes.

-- ---------------------------------------------------------------------------
-- Discount approvals (append-only ledger; the order holds the current value)
-- ---------------------------------------------------------------------------
CREATE TABLE order_discounts (
  id           uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id    uuid NOT NULL,
  branch_id    uuid NOT NULL,
  order_id     uuid NOT NULL,
  amount_vnd   bigint NOT NULL CHECK (amount_vnd BETWEEN 0 AND 1000000000),
  percent      smallint CHECK (percent BETWEEN 0 AND 100),
  reason       text NOT NULL CHECK (length(reason) BETWEEN 1 AND 200 AND reason !~ '[[:cntrl:]]'),
  requested_by uuid NOT NULL,
  approved_by  uuid,
  -- Ties the record to the transaction that changes the order (see guard_orders).
  xact_id      xid8 NOT NULL DEFAULT pg_current_xact_id(),
  created_at   timestamptz NOT NULL DEFAULT now(),
  CHECK (amount_vnd = 0 OR approved_by IS NOT NULL),
  CHECK (approved_by IS NULL OR approved_by <> requested_by),
  FOREIGN KEY (tenant_id, branch_id, order_id) REFERENCES orders (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, requested_by) REFERENCES users (tenant_id, id),
  FOREIGN KEY (tenant_id, approved_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('order_discounts', 'branch_id');
SELECT app.make_append_only('order_discounts');
CREATE INDEX order_discounts_order ON order_discounts (tenant_id, order_id, created_at);
-- xact_id and created_at always take their defaults.
GRANT SELECT, INSERT (tenant_id, branch_id, order_id, amount_vnd, percent, reason, requested_by, approved_by)
  ON order_discounts TO fnb_app;
-- Back-office jobs (still under RLS) read the ledger and may record a discount.
GRANT SELECT, INSERT (tenant_id, branch_id, order_id, amount_vnd, percent, reason, requested_by, approved_by)
  ON order_discounts TO fnb_platform;

CREATE OR REPLACE FUNCTION app.guard_orders() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  DECLARE
    v_money record;
  BEGIN
    IF TG_OP = 'INSERT' THEN
      IF NEW.status NOT IN ('open', 'pending_confirmation') THEN
        RAISE EXCEPTION 'invalid initial order status' USING ERRCODE = 'FN422';
      END IF;
      NEW.subtotal_vnd := 0;
      NEW.discount_vnd := 0;
      NEW.tax_vnd := 0;
      NEW.total_vnd := 0;
      NEW.paid_vnd := 0;
      NEW.version := 1;
      NEW.closed_at := NULL;
      RETURN NEW;
    END IF;

    IF OLD.status IN ('paid', 'cancelled') THEN
      RAISE EXCEPTION 'order is closed' USING ERRCODE = 'FN409';
    END IF;
    IF NEW.discount_vnd IS DISTINCT FROM OLD.discount_vnd THEN
      IF NOT EXISTS (
           SELECT 1 FROM public.order_discounts d
            WHERE d.tenant_id = OLD.tenant_id AND d.order_id = OLD.id
              AND d.amount_vnd = NEW.discount_vnd AND d.xact_id = pg_current_xact_id()
         ) THEN
        RAISE EXCEPTION 'discount change is not recorded' USING ERRCODE = 'FN409';
      END IF;
    END IF;

    v_money := app.order_money(OLD.id);
    NEW.id := OLD.id;
    NEW.tenant_id := OLD.tenant_id;
    NEW.branch_id := OLD.branch_id;
    NEW.code := OLD.code;
    NEW.created_at := OLD.created_at;
    NEW.subtotal_vnd := v_money.subtotal_vnd;
    NEW.tax_vnd := 0; -- VAT rules: see docs/ROADMAP.md (e-invoice phase)
    IF NEW.discount_vnd > NEW.subtotal_vnd THEN
      RAISE EXCEPTION 'discount exceeds subtotal' USING ERRCODE = 'FN422';
    END IF;
    NEW.total_vnd := NEW.subtotal_vnd - NEW.discount_vnd + NEW.tax_vnd;
    NEW.paid_vnd := v_money.paid_vnd;
    -- The bill version changes whenever the amount due changes (total or paid),
    -- which invalidates any VietQR intent issued for the previous balance.
    NEW.version := CASE
      WHEN NEW.total_vnd IS DISTINCT FROM OLD.total_vnd OR NEW.paid_vnd IS DISTINCT FROM OLD.paid_vnd
        THEN OLD.version + 1
      ELSE OLD.version
    END;
    -- A fully discounted round (total 0) is closed as paid explicitly by the API.
    IF NEW.status <> 'cancelled' AND NEW.paid_vnd = NEW.total_vnd
       AND (NEW.total_vnd > 0 OR (NEW.status = 'paid' AND NEW.discount_vnd > 0)) THEN
      NEW.status := 'paid';
      NEW.closed_at := now();
    ELSIF NEW.status = 'paid' THEN
      RAISE EXCEPTION 'order is not fully paid' USING ERRCODE = 'FN409';
    END IF;
    NEW.updated_at := now();
    RETURN NEW;
  END
  $$;

-- ---------------------------------------------------------------------------
-- Voids: an approver is mandatory from now on (older rows are left as they are)
-- ---------------------------------------------------------------------------
ALTER TABLE order_items ADD CONSTRAINT order_items_void_approved
  CHECK (kitchen_status <> 'voided' OR void_approved_by IS NOT NULL) NOT VALID;

-- ---------------------------------------------------------------------------
-- Split bill: whole lines move between unpaid rounds of one table
-- ---------------------------------------------------------------------------
GRANT UPDATE (order_id) ON order_items TO fnb_app;

CREATE OR REPLACE FUNCTION app.guard_order_items() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  DECLARE
    v_status text;
    v_from record;
    v_to record;
  BEGIN
    IF TG_OP = 'UPDATE' AND NEW.order_id IS DISTINCT FROM OLD.order_id THEN
      IF OLD.kitchen_status = 'voided' THEN
        RAISE EXCEPTION 'voided items are final' USING ERRCODE = 'FN409';
      END IF;
      IF to_jsonb(NEW) - 'order_id' IS DISTINCT FROM to_jsonb(OLD) - 'order_id' THEN
        RAISE EXCEPTION 'a moved line keeps everything but its round' USING ERRCODE = 'FN409';
      END IF;
      SELECT o.status, o.table_id INTO v_from FROM public.orders o WHERE o.id = OLD.order_id;
      SELECT o.status, o.table_id INTO v_to FROM public.orders o WHERE o.id = NEW.order_id;
      IF v_from.status NOT IN ('open', 'awaiting_payment')
         OR v_to.status NOT IN ('open', 'awaiting_payment') THEN
        RAISE EXCEPTION 'order is closed' USING ERRCODE = 'FN409';
      END IF;
      IF v_from.table_id IS NULL OR v_from.table_id IS DISTINCT FROM v_to.table_id THEN
        RAISE EXCEPTION 'lines move only between rounds of one table' USING ERRCODE = 'FN409';
      END IF;
      RETURN NEW;
    END IF;

    SELECT o.status INTO v_status FROM public.orders o WHERE o.id = NEW.order_id;
    IF v_status = 'cancelled' THEN
      RAISE EXCEPTION 'order is closed' USING ERRCODE = 'FN409';
    END IF;
    IF TG_OP = 'INSERT' THEN
      IF v_status = 'paid' THEN
        RAISE EXCEPTION 'order is closed' USING ERRCODE = 'FN409';
      END IF;
      RETURN NEW;
    END IF;

    IF OLD.kitchen_status = 'voided' THEN
      RAISE EXCEPTION 'voided items are final' USING ERRCODE = 'FN409';
    END IF;
    IF v_status = 'paid' AND (
         NEW.kitchen_status = 'voided'
         OR to_jsonb(NEW) - 'kitchen_status' IS DISTINCT FROM to_jsonb(OLD) - 'kitchen_status'
       ) THEN
      RAISE EXCEPTION 'order is closed' USING ERRCODE = 'FN409';
    END IF;
    IF NEW.kitchen_status <> OLD.kitchen_status AND NEW.kitchen_status <> 'voided' THEN
      IF v_status = 'pending_confirmation' THEN
        RAISE EXCEPTION 'order is not confirmed' USING ERRCODE = 'FN409';
      END IF;
      IF (OLD.kitchen_status, NEW.kitchen_status) NOT IN (
           ('pending', 'preparing'), ('pending', 'ready'),
           ('preparing', 'pending'), ('preparing', 'ready'),
           ('ready', 'preparing'), ('ready', 'served')
         ) THEN
        RAISE EXCEPTION 'kitchen move not allowed' USING ERRCODE = 'FN409';
      END IF;
    END IF;
    RETURN NEW;
  END
  $$;

-- Both rounds re-derive their money (touch_order only sees the new round).
CREATE FUNCTION app.touch_rounds_of_moved_line() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    UPDATE public.orders SET updated_at = now() WHERE id IN (OLD.order_id, NEW.order_id);
    RETURN NULL;
  END
  $$;
CREATE TRIGGER order_items_moved AFTER UPDATE OF order_id ON order_items
  FOR EACH ROW WHEN (OLD.order_id IS DISTINCT FROM NEW.order_id)
  EXECUTE FUNCTION app.touch_rounds_of_moved_line();
