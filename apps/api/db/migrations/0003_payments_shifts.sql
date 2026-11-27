-- 0003 shifts, cash vouchers, payout accounts, bank webhooks, VietQR payment
-- intents and the payments ledger. Anti-fraud rules live in constraints and
-- triggers so that every code path (POS, webhook, offline sync) obeys them.

-- ---------------------------------------------------------------------------
-- Shifts (cash drawer sessions)
-- ---------------------------------------------------------------------------
CREATE TABLE shifts (
  id                uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id         uuid NOT NULL,
  branch_id         uuid NOT NULL,
  status            text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  opened_by         uuid NOT NULL,
  opened_at         timestamptz NOT NULL DEFAULT now(),
  opening_cash_vnd  bigint NOT NULL CHECK (opening_cash_vnd BETWEEN 0 AND 1000000000),
  closed_by         uuid,
  closed_at         timestamptz,
  counted_cash_vnd  bigint CHECK (counted_cash_vnd BETWEEN 0 AND 1000000000),
  expected_cash_vnd bigint,
  CHECK (
    (status = 'open' AND closed_at IS NULL AND closed_by IS NULL AND counted_cash_vnd IS NULL AND expected_cash_vnd IS NULL)
    OR (status = 'closed' AND closed_at IS NOT NULL AND closed_by IS NOT NULL
        AND counted_cash_vnd IS NOT NULL AND expected_cash_vnd IS NOT NULL)
  ),
  UNIQUE (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id),
  FOREIGN KEY (tenant_id, opened_by) REFERENCES users (tenant_id, id),
  FOREIGN KEY (tenant_id, closed_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('shifts', 'branch_id');
CREATE UNIQUE INDEX shifts_one_open_per_user ON shifts (tenant_id, branch_id, opened_by) WHERE status = 'open';
GRANT SELECT, INSERT, UPDATE (status, closed_by, closed_at, counted_cash_vnd) ON shifts TO fnb_app;

ALTER TABLE orders
  ADD FOREIGN KEY (tenant_id, branch_id, shift_id) REFERENCES shifts (tenant_id, branch_id, id);

-- ---------------------------------------------------------------------------
-- Payout bank accounts & payment provider webhooks
-- ---------------------------------------------------------------------------
CREATE TABLE bank_accounts (
  id             uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id      uuid NOT NULL REFERENCES tenants (id),
  bank_bin       text NOT NULL CHECK (bank_bin ~ '^[0-9]{6}$'),
  account_number text NOT NULL CHECK (account_number ~ '^[0-9A-Za-z]{4,30}$'),
  account_name   text NOT NULL CHECK (account_name ~ '^[A-Z0-9 ]{2,70}$'),
  status         text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'disabled')),
  -- Cooling-off: a new/changed payout account only becomes usable later,
  -- giving the owner time to react to an unexpected change notification.
  activates_at   timestamptz NOT NULL DEFAULT now() + interval '24 hours',
  created_by     uuid,
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, bank_bin, account_number),
  FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('bank_accounts');
CREATE POLICY lookup_read ON bank_accounts FOR SELECT TO fnb_lookup USING (true);
GRANT SELECT ON bank_accounts TO fnb_lookup;
GRANT SELECT, INSERT, UPDATE (status) ON bank_accounts TO fnb_app;

CREATE TABLE payment_webhook_endpoints (
  id                uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id         uuid NOT NULL,
  bank_account_id   uuid NOT NULL,
  provider          text NOT NULL CHECK (provider IN ('sepay', 'casso')),
  auth_scheme       text NOT NULL CHECK (auth_scheme IN ('sepay_hmac', 'sepay_apikey', 'casso_v2')),
  -- AES-256-GCM(SECRETS_ENCRYPTION_KEY): iv(12) | tag(16) | ciphertext.
  secret_ciphertext bytea NOT NULL CHECK (octet_length(secret_ciphertext) > 28),
  secret_hint       text CHECK (length(secret_hint) <= 8),
  status            text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  created_by        uuid,
  created_at        timestamptz NOT NULL DEFAULT now(),
  last_received_at  timestamptz,
  CHECK ((provider = 'sepay' AND auth_scheme IN ('sepay_hmac', 'sepay_apikey'))
      OR (provider = 'casso' AND auth_scheme = 'casso_v2')),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, bank_account_id) REFERENCES bank_accounts (tenant_id, id),
  FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('payment_webhook_endpoints');
CREATE POLICY lookup_read ON payment_webhook_endpoints FOR SELECT TO fnb_lookup USING (true);
GRANT SELECT ON payment_webhook_endpoints TO fnb_lookup;
-- The API never reads the encrypted secret directly (only via resolve_webhook_endpoint).
GRANT SELECT (id, tenant_id, bank_account_id, provider, auth_scheme, secret_hint, status, created_by, created_at, last_received_at),
      INSERT, UPDATE (status, last_received_at)
  ON payment_webhook_endpoints TO fnb_app;

CREATE TABLE bank_transactions (
  id                uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id         uuid NOT NULL,
  endpoint_id       uuid NOT NULL,
  provider          text NOT NULL CHECK (provider IN ('sepay', 'casso')),
  provider_txn_id   text NOT NULL CHECK (length(provider_txn_id) BETWEEN 1 AND 100),
  account_number    text NOT NULL CHECK (length(account_number) <= 40),
  direction         text NOT NULL CHECK (direction IN ('in', 'out')),
  amount_vnd        bigint NOT NULL CHECK (amount_vnd BETWEEN 0 AND 100000000000),
  content           text NOT NULL CHECK (length(content) <= 1000),
  occurred_at       timestamptz,
  received_at       timestamptz NOT NULL DEFAULT now(),
  match_status      text NOT NULL DEFAULT 'pending'
                    CHECK (match_status IN ('pending', 'matched', 'needs_review', 'ignored')),
  match_reason      text CHECK (length(match_reason) <= 60),
  payment_intent_id uuid,
  reviewed_by       uuid,
  reviewed_at       timestamptz,
  -- Provider retries / replays are absorbed here (idempotent ingestion).
  UNIQUE (tenant_id, provider, provider_txn_id),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, endpoint_id) REFERENCES payment_webhook_endpoints (tenant_id, id),
  FOREIGN KEY (tenant_id, reviewed_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('bank_transactions');
GRANT SELECT, INSERT, UPDATE (match_status, match_reason, payment_intent_id, reviewed_by, reviewed_at)
  ON bank_transactions TO fnb_app;

-- ---------------------------------------------------------------------------
-- VietQR payment intents: exact amount + random code, bound to order version
-- ---------------------------------------------------------------------------
CREATE TABLE payment_intents (
  id                  uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id           uuid NOT NULL,
  branch_id           uuid NOT NULL,
  order_id            uuid NOT NULL,
  order_version       integer NOT NULL,
  bank_account_id     uuid NOT NULL,
  code                text NOT NULL UNIQUE CHECK (code ~ '^FNB[0-9A-HJKMNP-TV-Z]{10}$'),
  amount_vnd          bigint NOT NULL CHECK (amount_vnd BETWEEN 1 AND 1000000000),
  status              text NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending', 'succeeded', 'expired', 'cancelled')),
  expires_at          timestamptz NOT NULL,
  created_by          uuid,
  created_at          timestamptz NOT NULL DEFAULT now(),
  succeeded_at        timestamptz,
  bank_transaction_id uuid,
  CHECK ((status = 'succeeded') = (bank_transaction_id IS NOT NULL AND succeeded_at IS NOT NULL)),
  CHECK (expires_at > created_at AND expires_at <= created_at + interval '30 minutes'),
  UNIQUE (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, branch_id, order_id) REFERENCES orders (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, bank_account_id) REFERENCES bank_accounts (tenant_id, id),
  FOREIGN KEY (tenant_id, bank_transaction_id) REFERENCES bank_transactions (tenant_id, id),
  FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('payment_intents', 'branch_id');
CREATE UNIQUE INDEX payment_intents_one_pending ON payment_intents (tenant_id, order_id) WHERE status = 'pending';
GRANT SELECT, INSERT, UPDATE (status, succeeded_at, bank_transaction_id) ON payment_intents TO fnb_app;

-- ---------------------------------------------------------------------------
-- Payments ledger (append-only; refunds are negative rows)
-- ---------------------------------------------------------------------------
CREATE TABLE payments (
  id                  uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id           uuid NOT NULL,
  branch_id           uuid NOT NULL,
  order_id            uuid NOT NULL,
  shift_id            uuid,
  kind                text NOT NULL CHECK (kind IN ('payment', 'refund')),
  method              text NOT NULL CHECK (method IN ('cash', 'bank_transfer', 'card', 'other')),
  amount_vnd          bigint NOT NULL CHECK (amount_vnd <> 0 AND abs(amount_vnd) <= 1000000000),
  bank_transaction_id uuid,
  payment_intent_id   uuid,
  approved_by         uuid,
  received_by         uuid,
  created_at          timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind = 'payment' AND amount_vnd > 0) OR (kind = 'refund' AND amount_vnd < 0)),
  -- A "bank transfer" needs a matched bank transaction or a second person.
  CHECK (method <> 'bank_transfer' OR bank_transaction_id IS NOT NULL OR approved_by IS NOT NULL),
  -- Cash always belongs to a drawer session.
  CHECK (method <> 'cash' OR shift_id IS NOT NULL),
  CHECK (kind <> 'refund' OR approved_by IS NOT NULL),
  CHECK (approved_by IS NULL OR received_by IS NULL OR approved_by <> received_by),
  FOREIGN KEY (tenant_id, branch_id, order_id) REFERENCES orders (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, branch_id, shift_id) REFERENCES shifts (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, bank_transaction_id) REFERENCES bank_transactions (tenant_id, id),
  FOREIGN KEY (tenant_id, branch_id, payment_intent_id) REFERENCES payment_intents (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, approved_by) REFERENCES users (tenant_id, id),
  FOREIGN KEY (tenant_id, received_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('payments', 'branch_id');
SELECT app.make_append_only('payments');
CREATE UNIQUE INDEX payments_bank_txn_once ON payments (tenant_id, bank_transaction_id)
  WHERE bank_transaction_id IS NOT NULL;
CREATE INDEX payments_order ON payments (tenant_id, order_id);
CREATE INDEX payments_shift ON payments (tenant_id, shift_id) WHERE shift_id IS NOT NULL;
GRANT SELECT, INSERT ON payments TO fnb_app;

-- ---------------------------------------------------------------------------
-- Cash vouchers (petty cash in/out, handover to owner)
-- ---------------------------------------------------------------------------
CREATE TABLE cash_vouchers (
  id           uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id    uuid NOT NULL,
  branch_id    uuid NOT NULL,
  shift_id     uuid NOT NULL,
  kind         text NOT NULL CHECK (kind IN ('in', 'out', 'handover')),
  amount_vnd   bigint NOT NULL CHECK (amount_vnd BETWEEN 1 AND 1000000000),
  category     text CHECK (length(category) <= 40),
  reason       text NOT NULL CHECK (length(reason) BETWEEN 3 AND 200 AND reason !~ '[[:cntrl:]]'),
  status       text NOT NULL CHECK (status IN ('pending', 'approved', 'rejected', 'confirmed')),
  created_by   uuid NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  approved_by  uuid,
  approved_at  timestamptz,
  confirmed_by uuid,
  confirmed_at timestamptz,
  -- Four-eyes: nobody approves or confirms their own voucher.
  CHECK (approved_by IS NULL OR approved_by <> created_by),
  CHECK (confirmed_by IS NULL OR confirmed_by <> created_by),
  -- A handover only counts once the recipient confirms it in their own session.
  CHECK (kind <> 'handover' OR status IN ('pending', 'confirmed', 'rejected')),
  CHECK (status <> 'confirmed' OR confirmed_by IS NOT NULL),
  FOREIGN KEY (tenant_id, branch_id, shift_id) REFERENCES shifts (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id),
  FOREIGN KEY (tenant_id, approved_by) REFERENCES users (tenant_id, id),
  FOREIGN KEY (tenant_id, confirmed_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('cash_vouchers', 'branch_id');
GRANT SELECT, INSERT, UPDATE (status, approved_by, approved_at, confirmed_by, confirmed_at)
  ON cash_vouchers TO fnb_app;

CREATE FUNCTION app.guard_cash_vouchers() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    IF (SELECT s.status FROM public.shifts s WHERE s.id = NEW.shift_id) <> 'open' THEN
      RAISE EXCEPTION 'shift is closed' USING ERRCODE = 'FN409';
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.status <> 'pending' THEN
      RAISE EXCEPTION 'voucher is final' USING ERRCODE = 'FN409';
    END IF;
    RETURN NEW;
  END
  $$;
CREATE TRIGGER cash_vouchers_guard BEFORE INSERT OR UPDATE ON cash_vouchers
  FOR EACH ROW EXECUTE FUNCTION app.guard_cash_vouchers();
-- ---------------------------------------------------------------------------
-- Server-authoritative money: the BEFORE triggers always derive subtotal,
-- total and paid amounts from order lines and the payments ledger, so a
-- client (or a buggy API path) can never write money columns.
-- ---------------------------------------------------------------------------
CREATE FUNCTION app.order_money(p_order_id uuid, OUT subtotal_vnd bigint, OUT paid_vnd bigint)
  LANGUAGE sql STABLE
  AS $$
    SELECT
      (SELECT COALESCE(SUM(i.quantity * (i.unit_price_vnd + COALESCE(
                (SELECT SUM(om.price_vnd * om.quantity) FROM public.order_item_modifiers om
                  WHERE om.tenant_id = i.tenant_id AND om.order_item_id = i.id), 0))), 0)::bigint
         FROM public.order_items i
        WHERE i.order_id = p_order_id AND i.kitchen_status <> 'voided'),
      (SELECT COALESCE(SUM(p.amount_vnd), 0)::bigint FROM public.payments p WHERE p.order_id = p_order_id)
  $$;

CREATE FUNCTION app.guard_orders() RETURNS trigger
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
    IF NEW.total_vnd > 0 AND NEW.paid_vnd = NEW.total_vnd AND NEW.status <> 'cancelled' THEN
      NEW.status := 'paid';
      NEW.closed_at := now();
    ELSIF NEW.status = 'paid' THEN
      RAISE EXCEPTION 'order is not fully paid' USING ERRCODE = 'FN409';
    END IF;
    NEW.updated_at := now();
    RETURN NEW;
  END
  $$;

-- Touching the order re-runs guard_orders, which recomputes the money.
CREATE FUNCTION app.touch_order() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    IF TG_TABLE_NAME = 'order_item_modifiers' THEN
      UPDATE public.orders o SET updated_at = now()
        FROM public.order_items i
       WHERE i.id = COALESCE(NEW.order_item_id, OLD.order_item_id) AND o.id = i.order_id;
    ELSE
      UPDATE public.orders SET updated_at = now() WHERE id = COALESCE(NEW.order_id, OLD.order_id);
    END IF;
    RETURN NULL;
  END
  $$;

-- Lines of a closed order can no longer change; voids are final.
CREATE FUNCTION app.guard_order_items() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  DECLARE
    v_status text;
  BEGIN
    SELECT o.status INTO v_status FROM public.orders o WHERE o.id = NEW.order_id;
    IF v_status IN ('paid', 'cancelled') THEN
      RAISE EXCEPTION 'order is closed' USING ERRCODE = 'FN409';
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.kitchen_status = 'voided' THEN
      RAISE EXCEPTION 'voided items are final' USING ERRCODE = 'FN409';
    END IF;
    RETURN NEW;
  END
  $$;

CREATE TRIGGER orders_guard BEFORE INSERT OR UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION app.guard_orders();
CREATE TRIGGER order_items_guard BEFORE INSERT OR UPDATE ON order_items
  FOR EACH ROW EXECUTE FUNCTION app.guard_order_items();
CREATE TRIGGER order_items_touch AFTER INSERT OR DELETE OR UPDATE OF quantity, unit_price_vnd, kitchen_status
  ON order_items FOR EACH ROW EXECUTE FUNCTION app.touch_order();
CREATE TRIGGER order_item_modifiers_touch AFTER INSERT OR DELETE ON order_item_modifiers
  FOR EACH ROW EXECUTE FUNCTION app.touch_order();

GRANT EXECUTE ON FUNCTION app.order_money(uuid) TO fnb_app, fnb_platform;

-- Payments can only be booked against open shifts and open orders; the order
-- (paid amount, status) is then recomputed by guard_orders. Over-payment is
-- rejected by the orders CHECK (paid_vnd <= total_vnd).
CREATE FUNCTION app.guard_payments() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    IF NEW.shift_id IS NOT NULL
       AND (SELECT s.status FROM public.shifts s WHERE s.id = NEW.shift_id) <> 'open' THEN
      RAISE EXCEPTION 'shift is closed' USING ERRCODE = 'FN409';
    END IF;
    RETURN NEW;
  END
  $$;
CREATE TRIGGER payments_guard BEFORE INSERT ON payments
  FOR EACH ROW EXECUTE FUNCTION app.guard_payments();
CREATE TRIGGER payments_touch_order AFTER INSERT ON payments
  FOR EACH ROW EXECUTE FUNCTION app.touch_order();

-- Any change of the amount due cancels pending VietQR intents (the customer
-- must be shown a fresh QR for the new balance).
CREATE FUNCTION app.cancel_stale_intents() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    IF NEW.status IN ('paid', 'cancelled') AND OLD.status NOT IN ('paid', 'cancelled') THEN
      UPDATE public.payment_intents SET status = 'cancelled'
       WHERE order_id = NEW.id AND status = 'pending';
    ELSIF NEW.version <> OLD.version THEN
      UPDATE public.payment_intents SET status = 'cancelled'
       WHERE order_id = NEW.id AND status = 'pending' AND order_version <> NEW.version;
    END IF;
    RETURN NULL;
  END
  $$;
CREATE TRIGGER orders_cancel_stale_intents AFTER UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION app.cancel_stale_intents();

-- Expected drawer cash is computed by the database, never sent by a client.
CREATE FUNCTION app.shift_expected_cash(p_shift_id uuid) RETURNS bigint
  LANGUAGE sql STABLE
  AS $$
    SELECT s.opening_cash_vnd
         + COALESCE((SELECT SUM(p.amount_vnd) FROM public.payments p
                      WHERE p.shift_id = s.id AND p.method = 'cash'), 0)
         + COALESCE((SELECT SUM(CASE v.kind WHEN 'in' THEN v.amount_vnd ELSE -v.amount_vnd END)
                       FROM public.cash_vouchers v
                      WHERE v.shift_id = s.id AND v.status IN ('approved', 'confirmed')), 0)
      FROM public.shifts s
     WHERE s.id = p_shift_id
  $$;

CREATE FUNCTION app.guard_shifts() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    IF OLD.status = 'closed' THEN
      RAISE EXCEPTION 'closed shifts are immutable' USING ERRCODE = 'FN409';
    END IF;
    NEW.opening_cash_vnd := OLD.opening_cash_vnd;
    NEW.opened_by := OLD.opened_by;
    NEW.opened_at := OLD.opened_at;
    IF NEW.status = 'closed' THEN
      IF EXISTS (SELECT 1 FROM public.cash_vouchers v WHERE v.shift_id = OLD.id AND v.status = 'pending') THEN
        RAISE EXCEPTION 'shift has pending vouchers' USING ERRCODE = 'FN409';
      END IF;
      NEW.closed_at := now();
      NEW.expected_cash_vnd := app.shift_expected_cash(OLD.id);
    END IF;
    RETURN NEW;
  END
  $$;
CREATE TRIGGER shifts_guard BEFORE UPDATE ON shifts
  FOR EACH ROW EXECUTE FUNCTION app.guard_shifts();

GRANT EXECUTE ON FUNCTION app.shift_expected_cash(uuid) TO fnb_app, fnb_platform;

-- Webhook endpoint → tenant + verification material (pre-context lookup).
CREATE FUNCTION app.resolve_webhook_endpoint(p_endpoint_id uuid)
  RETURNS TABLE (tenant_id uuid, provider text, auth_scheme text, bank_account_id uuid,
                 account_number text, secret_ciphertext bytea, status text)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = ''
  AS $$
    SELECT e.tenant_id, e.provider, e.auth_scheme, e.bank_account_id, a.account_number, e.secret_ciphertext,
           CASE WHEN t.status = 'active' THEN e.status ELSE 'disabled' END
      FROM public.payment_webhook_endpoints e
      JOIN public.bank_accounts a ON a.tenant_id = e.tenant_id AND a.id = e.bank_account_id
      JOIN public.tenants t ON t.id = e.tenant_id
     WHERE e.id = p_endpoint_id
  $$;
SELECT app.publish_lookup('app.resolve_webhook_endpoint(uuid)');
