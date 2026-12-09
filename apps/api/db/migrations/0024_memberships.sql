CREATE TABLE memberships (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id uuid NOT NULL, branch_id uuid NOT NULL, customer_id uuid NOT NULL,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 80 AND name !~ '[[:cntrl:]]'),
  kind text NOT NULL CHECK (kind IN ('sessions', 'time')),
  sessions integer CHECK (sessions BETWEEN 1 AND 1000),
  remaining integer,
  starts_on date NOT NULL, ends_on date NOT NULL CHECK (ends_on >= starts_on),
  price_vnd bigint NOT NULL CHECK (price_vnd BETWEEN 1 AND 1000000000),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind = 'sessions' AND sessions IS NOT NULL AND remaining BETWEEN 0 AND sessions)
    OR (kind = 'time' AND sessions IS NULL AND remaining IS NULL)),
  UNIQUE (tenant_id, id), UNIQUE (tenant_id, branch_id, id),
  UNIQUE (tenant_id, branch_id, customer_id, id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id),
  FOREIGN KEY (tenant_id, customer_id) REFERENCES customers (tenant_id, id),
  FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('memberships', 'branch_id');
CREATE INDEX memberships_page ON memberships (tenant_id, branch_id, id);
GRANT SELECT, INSERT (tenant_id, branch_id, customer_id, name, kind, sessions, remaining,
  starts_on, ends_on, price_vnd, created_by), UPDATE (remaining, ends_on, version)
  ON memberships TO fnb_app;
CREATE FUNCTION app.guard_membership() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.remaining IS DISTINCT FROM NEW.sessions THEN
      RAISE EXCEPTION 'invalid initial balance' USING ERRCODE = 'FN409';
    END IF;
  ELSIF pg_trigger_depth() < 2 THEN
    RAISE EXCEPTION 'membership requires a session or freeze event' USING ERRCODE = 'FN409';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER membership_guard BEFORE INSERT OR UPDATE ON memberships
  FOR EACH ROW EXECUTE FUNCTION app.guard_membership();
CREATE TABLE membership_freezes (
  id uuid PRIMARY KEY DEFAULT uuidv7(), tenant_id uuid NOT NULL, branch_id uuid NOT NULL,
  membership_id uuid NOT NULL, starts_on date NOT NULL, ends_on date NOT NULL,
  reason text NOT NULL CHECK (length(reason) BETWEEN 3 AND 200 AND reason !~ '[[:cntrl:]]'),
  created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_on >= starts_on AND ends_on - starts_on <= 90),
  FOREIGN KEY (tenant_id, branch_id, membership_id) REFERENCES memberships (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id),
  EXCLUDE USING gist (tenant_id WITH =, membership_id WITH =, daterange(starts_on, ends_on, '[]') WITH &&)
);
SELECT app.apply_tenant_rls('membership_freezes', 'branch_id');
GRANT SELECT, INSERT (tenant_id, branch_id, membership_id, starts_on, ends_on, reason, created_by)
  ON membership_freezes TO fnb_app;
CREATE FUNCTION app.apply_membership_freeze() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE m public.memberships; today date; days integer;
BEGIN
  SELECT * INTO m FROM public.memberships WHERE tenant_id = NEW.tenant_id
    AND branch_id = NEW.branch_id AND id = NEW.membership_id FOR UPDATE;
  SELECT (now() AT TIME ZONE timezone)::date INTO today FROM public.branches
    WHERE tenant_id = NEW.tenant_id AND id = NEW.branch_id;
  SELECT coalesce(sum(ends_on - starts_on + 1), 0) INTO days FROM public.membership_freezes
    WHERE tenant_id = NEW.tenant_id AND membership_id = NEW.membership_id;
  IF NEW.starts_on < today OR NEW.starts_on < m.starts_on OR NEW.ends_on > m.ends_on OR days > 180 THEN
    RAISE EXCEPTION 'invalid freeze period' USING ERRCODE = 'FN409';
  END IF;
  UPDATE public.memberships SET ends_on = ends_on + (NEW.ends_on - NEW.starts_on + 1), version = version + 1
   WHERE tenant_id = NEW.tenant_id AND branch_id = NEW.branch_id AND id = NEW.membership_id;
  RETURN NEW;
END $$;
CREATE TRIGGER membership_freeze_event AFTER INSERT ON membership_freezes
  FOR EACH ROW EXECUTE FUNCTION app.apply_membership_freeze();
ALTER TABLE appointments ADD COLUMN membership_id uuid;
ALTER TABLE appointments ADD CONSTRAINT appointments_membership
  FOREIGN KEY (tenant_id, branch_id, customer_id, membership_id)
  REFERENCES memberships (tenant_id, branch_id, customer_id, id);
ALTER TABLE appointments ADD CONSTRAINT appointments_one_package
  CHECK (membership_id IS NULL OR treatment_package_id IS NULL);
GRANT UPDATE (membership_id) ON appointments TO fnb_app;
CREATE TABLE membership_visits (
  id uuid PRIMARY KEY DEFAULT uuidv7(), tenant_id uuid NOT NULL, branch_id uuid NOT NULL,
  membership_id uuid NOT NULL, appointment_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, appointment_id),
  FOREIGN KEY (tenant_id, branch_id, membership_id) REFERENCES memberships (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, branch_id, appointment_id) REFERENCES appointments (tenant_id, branch_id, id)
);
SELECT app.apply_tenant_rls('membership_visits', 'branch_id');
GRANT SELECT, INSERT (tenant_id, branch_id, membership_id, appointment_id) ON membership_visits TO fnb_app;
CREATE FUNCTION app.guard_membership_visit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF pg_trigger_depth() < 2 THEN RAISE EXCEPTION 'visit requires check-in' USING ERRCODE = 'FN409'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER membership_visit_guard BEFORE INSERT ON membership_visits
  FOR EACH ROW EXECUTE FUNCTION app.guard_membership_visit();
CREATE FUNCTION app.consume_membership() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE today date;
BEGIN
  IF NEW.status = 'checked_in' AND OLD.status <> 'checked_in' AND NEW.membership_id IS NOT NULL THEN
    PERFORM id FROM public.memberships WHERE tenant_id = NEW.tenant_id AND id = NEW.membership_id FOR UPDATE;
    SELECT (now() AT TIME ZONE b.timezone)::date INTO today FROM public.branches b
      WHERE b.tenant_id = NEW.tenant_id AND b.id = NEW.branch_id;
    UPDATE public.memberships m SET remaining = CASE WHEN kind = 'sessions' THEN remaining - 1 ELSE NULL END,
      version = version + 1
     WHERE m.tenant_id = NEW.tenant_id AND m.branch_id = NEW.branch_id AND m.id = NEW.membership_id
       AND m.customer_id = NEW.customer_id AND today BETWEEN m.starts_on AND m.ends_on
       AND (m.kind = 'time' OR m.remaining > 0)
       AND NOT EXISTS (SELECT 1 FROM public.membership_freezes f WHERE f.tenant_id = m.tenant_id
         AND f.membership_id = m.id AND today BETWEEN f.starts_on AND f.ends_on);
    IF NOT FOUND THEN RAISE EXCEPTION 'membership unavailable' USING ERRCODE = 'FN409'; END IF;
    INSERT INTO public.membership_visits (tenant_id, branch_id, membership_id, appointment_id)
      VALUES (NEW.tenant_id, NEW.branch_id, NEW.membership_id, NEW.id);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER appointment_membership AFTER UPDATE OF status ON appointments
  FOR EACH ROW EXECUTE FUNCTION app.consume_membership();
DO $$ DECLARE t uuid; BEGIN
  FOR t IN SELECT id FROM tenants LOOP
    PERFORM set_config('app.tenant_id', t::text, true);
    INSERT INTO role_permissions (tenant_id, role_id, permission)
      SELECT t, r.id, p FROM roles r CROSS JOIN unnest(ARRAY['membership.view', 'membership.sell',
        'membership.freeze', 'trainer_shift.manage']) p
      WHERE r.tenant_id = t AND r.is_system AND r.key IN ('owner', 'manager') ON CONFLICT DO NOTHING;
  END LOOP;
  PERFORM set_config('app.tenant_id', '', true);
END $$;
