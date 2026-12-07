-- Sprint 3.4: review queue for bank transfers that matched no QR code.
-- Sprint 3.5: payout-account changes approved on an enrolled device (H2).

-- ---------------------------------------------------------------------------
-- A transfer payment books exactly what the bank reported as incoming
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.guard_payments() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  DECLARE
    v_status    text;
    v_direction text;
    v_amount    bigint;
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
    RETURN NEW;
  END
  $$;

-- ---------------------------------------------------------------------------
-- Review decisions are final and always name the reviewer
-- ---------------------------------------------------------------------------
CREATE FUNCTION app.guard_bank_transactions() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    IF OLD.match_status IN ('matched', 'ignored') THEN
      RAISE EXCEPTION 'bank transaction is settled' USING ERRCODE = 'FN409';
    END IF;
    IF NEW.match_status = 'pending' AND OLD.match_status <> 'pending' THEN
      RAISE EXCEPTION 'bank transaction cannot be reopened' USING ERRCODE = 'FN409';
    END IF;
    IF NEW.match_status = 'matched' AND NOT EXISTS (
         SELECT 1 FROM public.payments p
          WHERE p.tenant_id = NEW.tenant_id AND p.bank_transaction_id = NEW.id) THEN
      RAISE EXCEPTION 'a matched transfer needs its payment' USING ERRCODE = 'FN409';
    END IF;
    IF OLD.match_status = 'needs_review' AND NEW.match_status <> 'needs_review'
       AND (NEW.reviewed_by IS NULL OR NEW.reviewed_at IS NULL) THEN
      RAISE EXCEPTION 'a review decision names its reviewer' USING ERRCODE = 'FN409';
    END IF;
    RETURN NEW;
  END
  $$;
CREATE TRIGGER bank_transactions_guard BEFORE UPDATE ON bank_transactions
  FOR EACH ROW EXECUTE FUNCTION app.guard_bank_transactions();

CREATE INDEX bank_transactions_review ON bank_transactions (tenant_id, received_at)
  WHERE match_status = 'needs_review';

-- ---------------------------------------------------------------------------
-- Payout accounts: request (password) → approval on an enrolled device →
-- 24-hour cooling-off → live. Disabling is final.
-- ---------------------------------------------------------------------------
ALTER TABLE bank_accounts
  ADD COLUMN requested_device_id uuid,
  ADD COLUMN verified_by         uuid,
  ADD COLUMN verified_device_id  uuid,
  ADD COLUMN verified_at         timestamptz,
  ADD COLUMN disabled_by         uuid,
  ADD COLUMN disabled_at         timestamptz,
  ADD FOREIGN KEY (tenant_id, requested_device_id) REFERENCES devices (tenant_id, id),
  ADD FOREIGN KEY (tenant_id, verified_device_id) REFERENCES devices (tenant_id, id),
  ADD FOREIGN KEY (tenant_id, verified_by) REFERENCES users (tenant_id, id),
  ADD FOREIGN KEY (tenant_id, disabled_by) REFERENCES users (tenant_id, id);

-- A disabled account may be requested again later.
ALTER TABLE bank_accounts DROP CONSTRAINT bank_accounts_tenant_id_bank_bin_account_number_key;
CREATE UNIQUE INDEX bank_accounts_number_once ON bank_accounts (tenant_id, bank_bin, account_number)
  WHERE status <> 'disabled';

-- Staff can only file a pending request; going live is the trigger's decision.
REVOKE INSERT, UPDATE ON bank_accounts FROM fnb_app;
GRANT INSERT (tenant_id, bank_bin, account_number, account_name, created_by, requested_device_id),
      UPDATE (status, activates_at, verified_by, verified_device_id, verified_at, disabled_by, disabled_at)
  ON bank_accounts TO fnb_app;

CREATE FUNCTION app.guard_bank_accounts() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    IF OLD.status = 'disabled' THEN
      RAISE EXCEPTION 'disabled payout accounts are final' USING ERRCODE = 'FN409';
    END IF;
    IF NEW.status = 'disabled' THEN
      IF NEW.disabled_by IS NULL OR NEW.disabled_at IS NULL THEN
        RAISE EXCEPTION 'disabling names who did it' USING ERRCODE = 'FN409';
      END IF;
    ELSIF NEW.status = 'pending' AND OLD.status <> 'pending' THEN
      RAISE EXCEPTION 'payout account cannot go back to pending' USING ERRCODE = 'FN409';
    ELSIF NEW.status = 'active' AND OLD.status = 'pending' THEN
      IF NEW.verified_by IS NULL OR NEW.verified_at IS NULL OR NEW.verified_device_id IS NULL
         OR NEW.verified_device_id IS NOT DISTINCT FROM OLD.requested_device_id THEN
        RAISE EXCEPTION 'approve on another enrolled device' USING ERRCODE = 'FN409';
      END IF;
      IF OLD.created_at < now() - interval '24 hours' THEN
        RAISE EXCEPTION 'approval window has passed' USING ERRCODE = 'FN409';
      END IF;
      IF NEW.activates_at < now() + interval '24 hours' THEN
        RAISE EXCEPTION 'cooling-off period is mandatory' USING ERRCODE = 'FN409';
      END IF;
      -- The approving device was enrolled before the request was filed.
      IF NOT EXISTS (
           SELECT 1 FROM public.devices d
            WHERE d.tenant_id = NEW.tenant_id AND d.id = NEW.verified_device_id
              AND d.status = 'active' AND d.kind IN ('pos', 'owner')
              AND d.enrolled_at < OLD.created_at) THEN
        RAISE EXCEPTION 'approve on another enrolled device' USING ERRCODE = 'FN409';
      END IF;
    END IF;
    IF NEW.status <> 'disabled' AND (OLD.status <> 'pending' OR NEW.status = 'pending')
       AND (NEW.verified_by, NEW.verified_device_id, NEW.verified_at, NEW.activates_at)
           IS DISTINCT FROM (OLD.verified_by, OLD.verified_device_id, OLD.verified_at, OLD.activates_at) THEN
      RAISE EXCEPTION 'payout verification is final' USING ERRCODE = 'FN409';
    END IF;
    RETURN NEW;
  END
  $$;
CREATE TRIGGER bank_accounts_guard BEFORE UPDATE ON bank_accounts
  FOR EACH ROW EXECUTE FUNCTION app.guard_bank_accounts();
