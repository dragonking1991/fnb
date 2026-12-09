CREATE TABLE quotes (
  id uuid PRIMARY KEY DEFAULT uuidv7(), tenant_id uuid NOT NULL, branch_id uuid NOT NULL, customer_id uuid NOT NULL,
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 120 AND title !~ '[[:cntrl:]]'),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  offered_version integer, accepted_version integer, expires_at timestamptz, token_hash bytea,
  created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id), UNIQUE (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id),
  FOREIGN KEY (tenant_id, customer_id) REFERENCES customers (tenant_id, id),
  FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id),
  CHECK ((offered_version IS NULL AND token_hash IS NULL AND expires_at IS NULL)
    OR (offered_version = version AND token_hash IS NOT NULL AND expires_at IS NOT NULL)),
  CHECK (accepted_version IS NULL OR accepted_version = offered_version)
);
CREATE TABLE quote_revisions (
  tenant_id uuid NOT NULL, branch_id uuid NOT NULL, quote_id uuid NOT NULL, version integer NOT NULL,
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 120 AND title !~ '[[:cntrl:]]'),
  items jsonb NOT NULL CHECK (jsonb_typeof(items) = 'array' AND jsonb_array_length(items) BETWEEN 1 AND 50),
  total_vnd bigint NOT NULL CHECK (total_vnd BETWEEN 1 AND 1000000000),
  created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, branch_id, quote_id, version),
  FOREIGN KEY (tenant_id, branch_id, quote_id) REFERENCES quotes (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id)
);
ALTER TABLE quotes ADD CONSTRAINT quote_accepted_revision FOREIGN KEY (tenant_id, branch_id, id, accepted_version)
  REFERENCES quote_revisions (tenant_id, branch_id, quote_id, version);
CREATE TABLE project_milestones (
  id uuid PRIMARY KEY DEFAULT uuidv7(), tenant_id uuid NOT NULL, branch_id uuid NOT NULL, quote_id uuid NOT NULL,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120 AND name !~ '[[:cntrl:]]'),
  due_on date NOT NULL, done boolean NOT NULL DEFAULT false, version integer NOT NULL DEFAULT 1,
  created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, branch_id, quote_id) REFERENCES quotes (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id)
);
CREATE TABLE installments (
  id uuid PRIMARY KEY DEFAULT uuidv7(), tenant_id uuid NOT NULL, branch_id uuid NOT NULL, quote_id uuid NOT NULL,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 80 AND name !~ '[[:cntrl:]]'),
  due_on date NOT NULL, amount_vnd bigint NOT NULL CHECK (amount_vnd BETWEEN 1 AND 1000000000),
  created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, branch_id, quote_id) REFERENCES quotes (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id)
);
CREATE TABLE installment_receipts (
  id uuid PRIMARY KEY DEFAULT uuidv7(), tenant_id uuid NOT NULL, branch_id uuid NOT NULL, installment_id uuid NOT NULL,
  bank_transaction_id uuid NOT NULL, amount_vnd bigint NOT NULL CHECK (amount_vnd > 0),
  reason text NOT NULL CHECK (length(reason) BETWEEN 3 AND 200 AND reason !~ '[[:cntrl:]]'),
  reconciled_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, bank_transaction_id),
  FOREIGN KEY (tenant_id, branch_id, installment_id) REFERENCES installments (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, bank_transaction_id) REFERENCES bank_transactions (tenant_id, id),
  FOREIGN KEY (tenant_id, reconciled_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('quotes', 'branch_id');
SELECT app.apply_tenant_rls('quote_revisions', 'branch_id');
SELECT app.apply_tenant_rls('project_milestones', 'branch_id');
SELECT app.apply_tenant_rls('installments', 'branch_id');
SELECT app.apply_tenant_rls('installment_receipts', 'branch_id');
CREATE INDEX quotes_page ON quotes (tenant_id, branch_id, id);
CREATE INDEX installments_quote ON installments (tenant_id, branch_id, quote_id, id);
CREATE INDEX installment_receipts_installment ON installment_receipts (tenant_id, branch_id, installment_id);
GRANT SELECT, INSERT (tenant_id, branch_id, customer_id, title, created_by),
  UPDATE (title, version, offered_version, accepted_version, expires_at, token_hash) ON quotes TO fnb_app;
GRANT SELECT, INSERT ON quote_revisions TO fnb_app;
GRANT SELECT, INSERT (tenant_id, branch_id, quote_id, name, due_on, created_by),
  UPDATE (done, version) ON project_milestones TO fnb_app;
GRANT SELECT, INSERT (tenant_id, branch_id, quote_id, name, due_on, amount_vnd, created_by) ON installments TO fnb_app;
GRANT SELECT, INSERT (tenant_id, branch_id, installment_id, bank_transaction_id, amount_vnd, reason, reconciled_by)
  ON installment_receipts TO fnb_app;
CREATE FUNCTION app.guard_accepted_quote() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.accepted_version IS NOT NULL THEN RAISE EXCEPTION 'accepted quote is immutable' USING ERRCODE = 'FN409'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER quote_accepted_guard BEFORE UPDATE ON quotes FOR EACH ROW EXECUTE FUNCTION app.guard_accepted_quote();
CREATE FUNCTION app.require_accepted_project() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE accepted integer;
BEGIN
  SELECT accepted_version INTO accepted FROM public.quotes WHERE tenant_id = NEW.tenant_id
    AND branch_id = NEW.branch_id AND id = NEW.quote_id FOR UPDATE;
  IF accepted IS NULL THEN RAISE EXCEPTION 'accepted quote required' USING ERRCODE = 'FN409'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER milestone_accepted BEFORE INSERT ON project_milestones FOR EACH ROW EXECUTE FUNCTION app.require_accepted_project();
CREATE TRIGGER installment_accepted BEFORE INSERT ON installments FOR EACH ROW EXECUTE FUNCTION app.require_accepted_project();
CREATE FUNCTION app.guard_installment_total() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target bigint; planned bigint;
BEGIN
  SELECT r.total_vnd INTO target FROM public.quotes q JOIN public.quote_revisions r
    ON r.tenant_id = q.tenant_id AND r.branch_id = q.branch_id AND r.quote_id = q.id AND r.version = q.accepted_version
    WHERE q.tenant_id = NEW.tenant_id AND q.branch_id = NEW.branch_id AND q.id = NEW.quote_id FOR UPDATE OF q;
  SELECT coalesce(sum(amount_vnd), 0) INTO planned FROM public.installments WHERE tenant_id = NEW.tenant_id AND quote_id = NEW.quote_id;
  IF target IS NULL OR planned + NEW.amount_vnd > target THEN
    RAISE EXCEPTION 'installment total exceeds accepted quote' USING ERRCODE = 'FN409';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER installment_total BEFORE INSERT ON installments FOR EACH ROW EXECUTE FUNCTION app.guard_installment_total();
CREATE FUNCTION app.apply_installment_receipt() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target bigint; paid bigint; bank public.bank_transactions;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.tenant_id::text || ':' || NEW.installment_id::text, 0));
  SELECT amount_vnd INTO target FROM public.installments WHERE tenant_id = NEW.tenant_id
    AND branch_id = NEW.branch_id AND id = NEW.installment_id;
  SELECT * INTO bank FROM public.bank_transactions WHERE tenant_id = NEW.tenant_id AND id = NEW.bank_transaction_id FOR UPDATE;
  SELECT coalesce(sum(amount_vnd), 0) INTO paid FROM public.installment_receipts
    WHERE tenant_id = NEW.tenant_id AND installment_id = NEW.installment_id AND id <> NEW.id;
  IF target IS NULL OR bank.id IS NULL OR bank.direction <> 'in' OR bank.match_status <> 'needs_review'
    OR bank.payment_intent_id IS NOT NULL OR NEW.amount_vnd <> bank.amount_vnd OR NEW.amount_vnd > target - paid
    OR NOT EXISTS (SELECT 1 FROM public.payment_webhook_endpoints e JOIN public.bank_accounts a
      ON a.tenant_id = e.tenant_id AND a.id = e.bank_account_id WHERE e.tenant_id = NEW.tenant_id
      AND e.id = bank.endpoint_id AND a.account_number = bank.account_number) THEN
    RAISE EXCEPTION 'verified unallocated receipt required' USING ERRCODE = 'FN409';
  END IF;
  UPDATE public.bank_transactions SET match_status = 'matched', match_reason = 'installment_reconciled',
    reviewed_by = NEW.reconciled_by, reviewed_at = now() WHERE tenant_id = NEW.tenant_id AND id = bank.id;
  RETURN NEW;
END $$;
CREATE TRIGGER installment_receipt_event AFTER INSERT ON installment_receipts FOR EACH ROW EXECUTE FUNCTION app.apply_installment_receipt();
CREATE OR REPLACE FUNCTION app.guard_bank_transactions() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.match_status IN ('matched', 'ignored') THEN
    RAISE EXCEPTION 'bank transaction is settled' USING ERRCODE = 'FN409';
  END IF;
  IF NEW.match_status = 'pending' AND OLD.match_status <> 'pending' THEN
    RAISE EXCEPTION 'bank transaction cannot be reopened' USING ERRCODE = 'FN409';
  END IF;
  IF NEW.match_status = 'matched'
     AND NOT EXISTS (SELECT 1 FROM public.payments p WHERE p.tenant_id = NEW.tenant_id AND p.bank_transaction_id = NEW.id)
     AND NOT EXISTS (SELECT 1 FROM public.installment_receipts r WHERE r.tenant_id = NEW.tenant_id AND r.bank_transaction_id = NEW.id) THEN
    RAISE EXCEPTION 'a matched transfer needs its payment' USING ERRCODE = 'FN409';
  END IF;
  IF OLD.match_status = 'needs_review' AND NEW.match_status <> 'needs_review'
     AND (NEW.reviewed_by IS NULL OR NEW.reviewed_at IS NULL) THEN
    RAISE EXCEPTION 'a review decision names its reviewer' USING ERRCODE = 'FN409';
  END IF;
  RETURN NEW;
END $$;
DO $$ DECLARE t uuid; BEGIN
  FOR t IN SELECT id FROM tenants LOOP
    PERFORM set_config('app.tenant_id', t::text, true);
    INSERT INTO role_permissions (tenant_id, role_id, permission)
      SELECT t, r.id, p FROM roles r CROSS JOIN unnest(ARRAY['quote.view', 'quote.manage', 'project.manage',
        'installment.view', 'installment.reconcile']) p
      WHERE r.tenant_id = t AND r.is_system AND r.key IN ('owner', 'manager') ON CONFLICT DO NOTHING;
  END LOOP;
  PERFORM set_config('app.tenant_id', '', true);
END $$;
