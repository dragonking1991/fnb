-- KL-01: MoMo wallet payments (MoMo Payment Gateway v2, captureWallet).
-- The shop brings its own MoMo Business credentials. Every payment is created
-- server-side for an order round's exact balance; only a signed IPN (or the
-- server's own status query to MoMo) can settle it, exactly once.

-- ---------------------------------------------------------------------------
-- Merchant credentials. The secret key is sealed with SECRETS_ENCRYPTION_KEY
-- and never readable by the API role; changing where money lands waits a
-- 24-hour cooling-off in production (H2, account substitution).
-- ---------------------------------------------------------------------------
CREATE TABLE momo_merchants (
  id                uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id         uuid NOT NULL,
  environment       text NOT NULL CHECK (environment IN ('sandbox', 'production')),
  partner_code      text NOT NULL CHECK (partner_code ~ '^[A-Za-z0-9_]{4,40}$'),
  access_key        text NOT NULL CHECK (access_key ~ '^[A-Za-z0-9_-]{8,64}$'),
  -- AES-256-GCM(SECRETS_ENCRYPTION_KEY): iv(12) | tag(16) | ciphertext.
  secret_ciphertext bytea NOT NULL CHECK (octet_length(secret_ciphertext) > 28),
  secret_hint       text NOT NULL CHECK (length(secret_hint) <= 8),
  status            text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  activates_at      timestamptz NOT NULL,
  created_by        uuid NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  disabled_by       uuid,
  disabled_at       timestamptz,
  last_ipn_at       timestamptz,
  CHECK ((status = 'disabled') = (disabled_by IS NOT NULL AND disabled_at IS NOT NULL)),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id),
  FOREIGN KEY (tenant_id, disabled_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('momo_merchants');
CREATE POLICY lookup_read ON momo_merchants FOR SELECT TO fnb_lookup USING (true);
GRANT SELECT ON momo_merchants TO fnb_lookup;
GRANT SELECT (id, tenant_id, environment, partner_code, access_key, secret_hint, status, activates_at,
              created_by, created_at, disabled_by, disabled_at, last_ipn_at),
      INSERT (id, tenant_id, environment, partner_code, access_key, secret_ciphertext, secret_hint,
              activates_at, created_by),
      UPDATE (status, disabled_by, disabled_at, last_ipn_at)
  ON momo_merchants TO fnb_app;
-- Back-office jobs (still under RLS) may read everything but the sealed secret.
GRANT SELECT (id, tenant_id, environment, partner_code, secret_hint, status, activates_at, created_by,
              created_at, disabled_by, disabled_at, last_ipn_at)
  ON momo_merchants TO fnb_platform;

CREATE FUNCTION app.guard_momo_merchants() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    IF TG_OP = 'INSERT' THEN
      NEW.created_at := now();
      IF NEW.status <> 'active' THEN
        RAISE EXCEPTION 'a new MoMo merchant starts active' USING ERRCODE = 'FN409';
      END IF;
      IF NEW.environment = 'production' AND NEW.activates_at < now() + interval '24 hours' THEN
        RAISE EXCEPTION 'cooling-off period is mandatory' USING ERRCODE = 'FN409';
      END IF;
      IF NEW.activates_at < now() THEN
        RAISE EXCEPTION 'activation cannot be in the past' USING ERRCODE = 'FN409';
      END IF;
      RETURN NEW;
    END IF;
    IF OLD.status = 'disabled' AND NEW.status = 'disabled'
       AND NEW.last_ipn_at IS DISTINCT FROM OLD.last_ipn_at
       AND (NEW.disabled_by, NEW.disabled_at) IS NOT DISTINCT FROM (OLD.disabled_by, OLD.disabled_at) THEN
      -- Late notifications for payments created before disabling still land.
      RETURN NEW;
    END IF;
    IF OLD.status = 'disabled' THEN
      RAISE EXCEPTION 'disabled MoMo merchants are final' USING ERRCODE = 'FN409';
    END IF;
    RETURN NEW;
  END
  $$;
CREATE TRIGGER momo_merchants_guard BEFORE INSERT OR UPDATE ON momo_merchants
  FOR EACH ROW EXECUTE FUNCTION app.guard_momo_merchants();

-- Merchant → tenant + signing material, before any tenant context exists
-- (IPN callbacks) or for the server's own calls to MoMo.
CREATE FUNCTION app.resolve_momo_merchant(p_merchant_id uuid)
  RETURNS TABLE (tenant_id uuid, environment text, partner_code text, access_key text,
                 secret_ciphertext bytea, status text, activates_at timestamptz)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = ''
  AS $$
    SELECT m.tenant_id, m.environment, m.partner_code, m.access_key, m.secret_ciphertext,
           CASE WHEN t.status = 'active' THEN m.status ELSE 'disabled' END,
           m.activates_at
      FROM public.momo_merchants m
      JOIN public.tenants t ON t.id = m.tenant_id
     WHERE m.id = p_merchant_id
  $$;
SELECT app.publish_lookup('app.resolve_momo_merchant(uuid)');

-- ---------------------------------------------------------------------------
-- MoMo payments: exact amount, bound to the order version, settled once
-- ---------------------------------------------------------------------------
CREATE TABLE momo_payments (
  id            uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id     uuid NOT NULL,
  branch_id     uuid NOT NULL,
  order_id      uuid NOT NULL,
  order_version integer NOT NULL,
  merchant_id   uuid NOT NULL,
  -- Our orderId at MoMo: random, unguessable, unique across all tenants.
  momo_order_id text NOT NULL UNIQUE CHECK (momo_order_id ~ '^FNBM[0-9A-HJKMNP-TV-Z]{16}$'),
  amount_vnd    bigint NOT NULL CHECK (amount_vnd BETWEEN 1000 AND 50000000),
  status        text NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'succeeded', 'failed', 'cancelled', 'needs_review')),
  qr_code       text CHECK (length(qr_code) <= 2000),
  pay_url       text CHECK (pay_url ~ '^https://' AND length(pay_url) <= 1000),
  deeplink      text CHECK (deeplink ~ '^momo://' AND length(deeplink) <= 2000),
  expires_at    timestamptz NOT NULL,
  created_by    uuid,
  created_at    timestamptz NOT NULL DEFAULT now(),
  trans_id      bigint,
  result_code   integer,
  settled_at    timestamptz,
  CHECK (expires_at > created_at AND expires_at <= created_at + interval '30 minutes'),
  CHECK ((status IN ('succeeded', 'needs_review')) = (trans_id IS NOT NULL AND settled_at IS NOT NULL)),
  UNIQUE (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, branch_id, order_id) REFERENCES orders (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, merchant_id) REFERENCES momo_merchants (tenant_id, id),
  FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('momo_payments', 'branch_id');
CREATE UNIQUE INDEX momo_payments_one_pending ON momo_payments (tenant_id, order_id) WHERE status = 'pending';
-- One MoMo transaction can never settle two payments.
CREATE UNIQUE INDEX momo_payments_trans_once ON momo_payments (merchant_id, trans_id) WHERE trans_id IS NOT NULL;
GRANT SELECT,
      INSERT (tenant_id, branch_id, order_id, order_version, merchant_id, momo_order_id, amount_vnd,
              expires_at, created_by),
      UPDATE (status, qr_code, pay_url, deeplink, trans_id, result_code, settled_at)
  ON momo_payments TO fnb_app;
-- UPDATE (status): back-office order changes fire app.cancel_stale_intents().
GRANT SELECT, UPDATE (status) ON momo_payments TO fnb_platform;

CREATE FUNCTION app.guard_momo_payments() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    IF TG_OP = 'INSERT' THEN
      NEW.created_at := now();
      IF NEW.status <> 'pending' THEN
        RAISE EXCEPTION 'a new MoMo payment is pending' USING ERRCODE = 'FN409';
      END IF;
      RETURN NEW;
    END IF;
    -- A settled outcome is final; a payment never goes back to pending.
    IF OLD.status IN ('succeeded', 'needs_review', 'failed')
       OR (NEW.status = 'pending' AND OLD.status <> 'pending') THEN
      RAISE EXCEPTION 'MoMo payment is settled' USING ERRCODE = 'FN409';
    END IF;
    -- A cancelled payment can still receive MoMo's late verdict.
    IF OLD.status = 'cancelled' AND NEW.status NOT IN ('cancelled', 'needs_review', 'failed') THEN
      RAISE EXCEPTION 'cancelled MoMo payment cannot succeed' USING ERRCODE = 'FN409';
    END IF;
    IF (NEW.qr_code, NEW.pay_url, NEW.deeplink) IS DISTINCT FROM (OLD.qr_code, OLD.pay_url, OLD.deeplink)
       AND (OLD.qr_code IS NOT NULL OR OLD.pay_url IS NOT NULL OR OLD.deeplink IS NOT NULL) THEN
      RAISE EXCEPTION 'MoMo checkout links are written once' USING ERRCODE = 'FN409';
    END IF;
    RETURN NEW;
  END
  $$;
CREATE TRIGGER momo_payments_guard BEFORE INSERT OR UPDATE ON momo_payments
  FOR EACH ROW EXECUTE FUNCTION app.guard_momo_payments();

-- ---------------------------------------------------------------------------
-- The ledger learns the "momo" method; such a row needs its settled payment
-- ---------------------------------------------------------------------------
ALTER TABLE payments DROP CONSTRAINT payments_method_check;
ALTER TABLE payments
  ADD CONSTRAINT payments_method_check
    CHECK (method IN ('cash', 'bank_transfer', 'card', 'other', 'momo')),
  ADD COLUMN momo_payment_id uuid,
  ADD CONSTRAINT payments_momo_link CHECK ((method = 'momo') = (momo_payment_id IS NOT NULL)),
  ADD FOREIGN KEY (tenant_id, branch_id, momo_payment_id)
    REFERENCES momo_payments (tenant_id, branch_id, id);
CREATE UNIQUE INDEX payments_momo_once ON payments (tenant_id, momo_payment_id)
  WHERE momo_payment_id IS NOT NULL;

CREATE OR REPLACE FUNCTION app.guard_payments() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  DECLARE
    v_status    text;
    v_direction text;
    v_amount    bigint;
    v_order     uuid;
  BEGIN
    IF NEW.shift_id IS NOT NULL THEN
      SELECT status INTO v_status FROM public.shifts
       WHERE tenant_id = NEW.tenant_id AND branch_id = NEW.branch_id AND id = NEW.shift_id
       FOR UPDATE;
      IF v_status IS DISTINCT FROM 'open' THEN
        RAISE EXCEPTION 'shift is closed or unavailable' USING ERRCODE = 'FN409';
      END IF;
    END IF;
    IF NEW.bank_transaction_id IS NOT NULL THEN
      SELECT direction, amount_vnd INTO v_direction, v_amount FROM public.bank_transactions
       WHERE tenant_id = NEW.tenant_id AND id = NEW.bank_transaction_id;
      IF v_direction IS DISTINCT FROM 'in' OR v_amount IS DISTINCT FROM NEW.amount_vnd
         OR NEW.kind <> 'payment' OR NEW.method <> 'bank_transfer' THEN
        RAISE EXCEPTION 'payment does not match its bank transaction' USING ERRCODE = 'FN409';
      END IF;
    END IF;
    IF NEW.momo_payment_id IS NOT NULL THEN
      SELECT status, amount_vnd, order_id INTO v_status, v_amount, v_order FROM public.momo_payments
       WHERE tenant_id = NEW.tenant_id AND id = NEW.momo_payment_id;
      IF v_status IS DISTINCT FROM 'succeeded' OR v_amount IS DISTINCT FROM NEW.amount_vnd
         OR v_order IS DISTINCT FROM NEW.order_id OR NEW.kind <> 'payment' THEN
        RAISE EXCEPTION 'payment does not match its MoMo transaction' USING ERRCODE = 'FN409';
      END IF;
    END IF;
    RETURN NEW;
  END
  $$;

-- Any change of the amount due also cancels pending MoMo payments.
CREATE OR REPLACE FUNCTION app.cancel_stale_intents() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    IF NEW.status IN ('paid', 'cancelled') AND OLD.status NOT IN ('paid', 'cancelled') THEN
      UPDATE public.payment_intents SET status = 'cancelled'
       WHERE order_id = NEW.id AND status = 'pending';
      UPDATE public.momo_payments SET status = 'cancelled'
       WHERE order_id = NEW.id AND status = 'pending';
    ELSIF NEW.version <> OLD.version THEN
      UPDATE public.payment_intents SET status = 'cancelled'
       WHERE order_id = NEW.id AND status = 'pending' AND order_version <> NEW.version;
      UPDATE public.momo_payments SET status = 'cancelled'
       WHERE order_id = NEW.id AND status = 'pending' AND order_version <> NEW.version;
    END IF;
    RETURN NULL;
  END
  $$;
