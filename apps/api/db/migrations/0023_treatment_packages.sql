CREATE TABLE treatment_packages (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 80 AND name !~ '[[:cntrl:]]'),
  sessions_total integer NOT NULL CHECK (sessions_total BETWEEN 1 AND 100),
  sessions_remaining integer NOT NULL,
  price_vnd bigint NOT NULL CHECK (price_vnd BETWEEN 1 AND 1000000000),
  expires_on date,
  idempotency_key uuid NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (sessions_remaining BETWEEN 0 AND sessions_total),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, branch_id, id),
  UNIQUE (tenant_id, branch_id, idempotency_key),
  UNIQUE (tenant_id, branch_id, customer_id, id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id),
  FOREIGN KEY (tenant_id, customer_id) REFERENCES customers (tenant_id, id),
  FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('treatment_packages', 'branch_id');
CREATE INDEX treatment_packages_customer ON treatment_packages
  (tenant_id, branch_id, customer_id, created_at DESC);
GRANT SELECT, INSERT (tenant_id, branch_id, customer_id, name, sessions_total,
  sessions_remaining, price_vnd, expires_on, idempotency_key, created_by)
  ON treatment_packages TO fnb_app;
GRANT UPDATE (sessions_remaining) ON treatment_packages TO fnb_app;

CREATE FUNCTION app.guard_treatment_package_balance() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    IF TG_OP = 'INSERT' THEN
      IF NEW.sessions_remaining <> NEW.sessions_total THEN
        RAISE EXCEPTION 'invalid initial package balance' USING ERRCODE = 'FN409';
      END IF;
    ELSIF pg_trigger_depth() < 2 THEN
      RAISE EXCEPTION 'package balance requires a session event' USING ERRCODE = 'FN409';
    END IF;
    RETURN NEW;
  END
  $$;
CREATE TRIGGER treatment_package_balance_guard BEFORE INSERT OR UPDATE ON treatment_packages
  FOR EACH ROW EXECUTE FUNCTION app.guard_treatment_package_balance();

ALTER TABLE appointments ADD COLUMN treatment_package_id uuid;
ALTER TABLE appointments ADD CONSTRAINT appointments_treatment_package
  FOREIGN KEY (tenant_id, branch_id, customer_id, treatment_package_id)
  REFERENCES treatment_packages (tenant_id, branch_id, customer_id, id);
ALTER TABLE appointments ADD CONSTRAINT appointments_branch_id_unique UNIQUE
  (tenant_id, branch_id, id);
GRANT UPDATE (treatment_package_id) ON appointments TO fnb_app;

CREATE TABLE treatment_package_uses (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  package_id uuid NOT NULL,
  appointment_id uuid NOT NULL,
  consumed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, appointment_id),
  UNIQUE (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, branch_id, package_id)
    REFERENCES treatment_packages (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, branch_id, appointment_id)
    REFERENCES appointments (tenant_id, branch_id, id)
);
SELECT app.apply_tenant_rls('treatment_package_uses', 'branch_id');
CREATE INDEX treatment_package_uses_package ON treatment_package_uses
  (tenant_id, branch_id, package_id, consumed_at DESC);
GRANT SELECT ON treatment_package_uses TO fnb_app;
GRANT INSERT (tenant_id, branch_id, package_id, appointment_id)
  ON treatment_package_uses TO fnb_app;
CREATE FUNCTION app.guard_treatment_package_use() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    IF pg_trigger_depth() < 2 THEN
      RAISE EXCEPTION 'package use requires check-in' USING ERRCODE = 'FN409';
    END IF;
    RETURN NEW;
  END
  $$;
CREATE TRIGGER treatment_package_use_guard BEFORE INSERT ON treatment_package_uses
  FOR EACH ROW EXECUTE FUNCTION app.guard_treatment_package_use();

CREATE TABLE treatment_package_refunds (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  use_id uuid NOT NULL,
  reason text NOT NULL CHECK (length(reason) BETWEEN 3 AND 200 AND reason !~ '[[:cntrl:]]'),
  requested_by uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  decided_by uuid,
  decided_at timestamptz,
  CHECK (decided_by IS NULL OR decided_by <> requested_by),
  CHECK ((status = 'pending') = (decided_by IS NULL AND decided_at IS NULL)),
  UNIQUE (tenant_id, use_id),
  FOREIGN KEY (tenant_id, branch_id, use_id) REFERENCES treatment_package_uses (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, requested_by) REFERENCES users (tenant_id, id),
  FOREIGN KEY (tenant_id, decided_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('treatment_package_refunds', 'branch_id');
CREATE INDEX treatment_package_refunds_page ON treatment_package_refunds (tenant_id, branch_id, id);
GRANT SELECT, INSERT (tenant_id, branch_id, use_id, reason, requested_by),
  UPDATE (status, decided_by, decided_at) ON treatment_package_refunds TO fnb_app;
CREATE FUNCTION app.decide_treatment_package_refund() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    IF OLD.status <> 'pending' THEN
      RAISE EXCEPTION 'package refund is final' USING ERRCODE = 'FN409';
    END IF;
    IF NEW.status = 'approved' THEN
      UPDATE public.treatment_packages p SET sessions_remaining = sessions_remaining + 1
        FROM public.treatment_package_uses u
       WHERE u.tenant_id = NEW.tenant_id AND u.branch_id = NEW.branch_id AND u.id = NEW.use_id
         AND p.tenant_id = u.tenant_id AND p.branch_id = u.branch_id AND p.id = u.package_id;
    END IF;
    RETURN NEW;
  END
  $$;
CREATE TRIGGER treatment_package_refund_decision BEFORE UPDATE ON treatment_package_refunds
  FOR EACH ROW EXECUTE FUNCTION app.decide_treatment_package_refund();

CREATE FUNCTION app.consume_treatment_package_session() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    IF NEW.status = 'checked_in' AND OLD.status <> 'checked_in'
       AND NEW.treatment_package_id IS NOT NULL THEN
      UPDATE public.treatment_packages
         SET sessions_remaining = sessions_remaining - 1
       WHERE tenant_id = NEW.tenant_id
         AND branch_id = NEW.branch_id
         AND id = NEW.treatment_package_id
         AND customer_id = NEW.customer_id
         AND sessions_remaining > 0
         AND (expires_on IS NULL OR expires_on >= (
           SELECT (now() AT TIME ZONE b.timezone)::date FROM public.branches b
           WHERE b.tenant_id = NEW.tenant_id AND b.id = NEW.branch_id
         ));
      IF NOT FOUND THEN
        RAISE EXCEPTION 'treatment package unavailable' USING ERRCODE = 'FN409';
      END IF;
      INSERT INTO public.treatment_package_uses
        (tenant_id, branch_id, package_id, appointment_id)
      VALUES (NEW.tenant_id, NEW.branch_id, NEW.treatment_package_id, NEW.id);
    END IF;
    RETURN NEW;
  END
  $$;
CREATE TRIGGER appointments_consume_treatment_package
  AFTER UPDATE OF status ON appointments
  FOR EACH ROW EXECUTE FUNCTION app.consume_treatment_package_session();

DO $$
DECLARE t uuid;
BEGIN
  FOR t IN SELECT id FROM tenants LOOP
    PERFORM set_config('app.tenant_id', t::text, true);
    INSERT INTO role_permissions (tenant_id, role_id, permission)
      SELECT t, r.id, p FROM roles r
      CROSS JOIN unnest(ARRAY['treatment_package.view', 'treatment_package.sell',
        'treatment_package.refund_request', 'treatment_package.refund_approve']) p
      WHERE r.tenant_id = t AND r.is_system AND r.key IN ('owner', 'manager')
      ON CONFLICT DO NOTHING;
  END LOOP;
  PERFORM set_config('app.tenant_id', '', true);
END $$;
