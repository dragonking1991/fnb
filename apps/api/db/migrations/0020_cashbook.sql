-- Shared cashbook: shift-independent income/expense entries with four-eyes approval.
CREATE TABLE cashbook_categories (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  kind text NOT NULL CHECK (kind IN ('in', 'out')),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 60 AND name !~ '[[:cntrl:]]'),
  is_active boolean NOT NULL DEFAULT true,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  UNIQUE (tenant_id, id),
  -- Lets entries prove their kind matches the category's kind.
  UNIQUE (tenant_id, id, kind)
);
CREATE UNIQUE INDEX cashbook_categories_name ON cashbook_categories (tenant_id, kind, lower(name));
SELECT app.apply_tenant_rls('cashbook_categories');
GRANT SELECT, INSERT (tenant_id, kind, name, is_active),
  UPDATE (name, is_active, version) ON cashbook_categories TO fnb_app;

CREATE TABLE cashbook_entries (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('in', 'out')),
  category_id uuid NOT NULL,
  amount_vnd bigint NOT NULL CHECK (amount_vnd BETWEEN 1 AND 1000000000),
  method text NOT NULL CHECK (method IN ('cash', 'bank_transfer', 'card', 'momo', 'other')),
  occurred_on date NOT NULL,
  reason text NOT NULL CHECK (length(reason) BETWEEN 3 AND 200 AND reason !~ '[[:cntrl:]]'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_by uuid,
  approved_at timestamptz,
  CHECK (approved_by IS NULL OR approved_by <> created_by),
  CHECK ((status = 'pending') = (approved_by IS NULL AND approved_at IS NULL)),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id),
  FOREIGN KEY (tenant_id, category_id, kind) REFERENCES cashbook_categories (tenant_id, id, kind),
  FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id),
  FOREIGN KEY (tenant_id, approved_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('cashbook_entries', 'branch_id');
CREATE INDEX cashbook_entries_page ON cashbook_entries (tenant_id, branch_id, id);
CREATE INDEX cashbook_entries_day ON cashbook_entries (tenant_id, branch_id, occurred_on);
GRANT SELECT, INSERT (tenant_id, branch_id, kind, category_id, amount_vnd, method, occurred_on,
  reason, created_by),
  UPDATE (status, approved_by, approved_at) ON cashbook_entries TO fnb_app;

CREATE FUNCTION app.guard_cashbook_entries() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    IF OLD.status <> 'pending' THEN
      RAISE EXCEPTION 'cashbook entry is final' USING ERRCODE = 'FN409';
    END IF;
    RETURN NEW;
  END
  $$;
CREATE TRIGGER cashbook_entries_final BEFORE UPDATE ON cashbook_entries
  FOR EACH ROW EXECUTE FUNCTION app.guard_cashbook_entries();

DO $$
DECLARE t uuid;
BEGIN
  FOR t IN SELECT id FROM tenants LOOP
    PERFORM set_config('app.tenant_id', t::text, true);
    INSERT INTO role_permissions (tenant_id, role_id, permission)
      SELECT t, r.id, p FROM roles r
      CROSS JOIN unnest(ARRAY['cashbook.view', 'cashbook.create', 'cashbook.approve',
        'cashbook.manage']) p
      WHERE r.tenant_id = t AND r.is_system AND r.key IN ('owner', 'manager')
      ON CONFLICT DO NOTHING;
    INSERT INTO role_permissions (tenant_id, role_id, permission)
      SELECT t, r.id, 'cashbook.create' FROM roles r
      WHERE r.tenant_id = t AND r.is_system AND r.key = 'cashier'
      ON CONFLICT DO NOTHING;
  END LOOP;
  PERFORM set_config('app.tenant_id', '', true);
END $$;
