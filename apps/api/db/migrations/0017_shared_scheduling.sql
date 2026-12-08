-- Shared scheduling: tenant-owned clients, branch resources and explicit working windows.
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE customers (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  phone text NOT NULL CHECK (phone ~ '^\+[1-9][0-9]{7,14}$'),
  search_key text NOT NULL CHECK (length(search_key) <= 300),
  tags text[] NOT NULL DEFAULT '{}' CHECK (cardinality(tags) <= 20),
  notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 2000),
  messaging_consent boolean NOT NULL DEFAULT false,
  consent_updated_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, phone)
);
SELECT app.apply_tenant_rls('customers');
GRANT SELECT, INSERT (tenant_id, name, phone, search_key, tags, notes, messaging_consent),
  UPDATE (name, phone, search_key, tags, notes, messaging_consent, consent_updated_at, version)
  ON customers TO fnb_app;

CREATE TABLE resources (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  kind text NOT NULL CHECK (kind IN ('person', 'room', 'chair', 'equipment')),
  is_active boolean NOT NULL DEFAULT true,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  UNIQUE (tenant_id, branch_id, id),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id)
);
CREATE UNIQUE INDEX resources_name ON resources (tenant_id, branch_id, lower(name));
SELECT app.apply_tenant_rls('resources', 'branch_id');
GRANT SELECT, INSERT (tenant_id, branch_id, name, kind, is_active),
  UPDATE (name, kind, is_active, version) ON resources TO fnb_app;

CREATE TABLE resource_availability (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  resource_id uuid NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  CHECK (ends_at > starts_at AND ends_at <= starts_at + interval '31 days'),
  FOREIGN KEY (tenant_id, branch_id, resource_id)
    REFERENCES resources (tenant_id, branch_id, id),
  EXCLUDE USING gist (tenant_id WITH =, resource_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&)
);
SELECT app.apply_tenant_rls('resource_availability', 'branch_id');
GRANT SELECT, INSERT (tenant_id, branch_id, resource_id, starts_at, ends_at), DELETE
  ON resource_availability TO fnb_app;

CREATE TABLE appointments (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  resource_id uuid NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'booked'
    CHECK (status IN ('booked', 'checked_in', 'completed', 'cancelled', 'no_show')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at AND ends_at <= starts_at + interval '24 hours'),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id),
  FOREIGN KEY (tenant_id, customer_id) REFERENCES customers (tenant_id, id),
  FOREIGN KEY (tenant_id, branch_id, resource_id)
    REFERENCES resources (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id),
  -- Half-open ranges permit back-to-back bookings. Completed visits retain their slot.
  EXCLUDE USING gist (tenant_id WITH =, resource_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&)
    WHERE (status IN ('booked', 'checked_in', 'completed'))
);
SELECT app.apply_tenant_rls('appointments', 'branch_id');
CREATE INDEX appointments_calendar ON appointments (tenant_id, branch_id, starts_at);
GRANT SELECT, INSERT (tenant_id, branch_id, customer_id, resource_id, starts_at, ends_at, created_by),
  UPDATE (customer_id, resource_id, starts_at, ends_at, status, version)
  ON appointments TO fnb_app;

-- Existing system roles receive the new permissions; custom roles remain opt-in.
DO $$
DECLARE t uuid;
BEGIN
  FOR t IN SELECT id FROM tenants LOOP
    PERFORM set_config('app.tenant_id', t::text, true);
    INSERT INTO role_permissions (tenant_id, role_id, permission)
      SELECT t, r.id, p FROM roles r
      CROSS JOIN unnest(ARRAY['customer.view', 'customer.edit', 'customer.export',
        'resource.view', 'resource.manage', 'appointment.view', 'appointment.edit']) p
      WHERE r.tenant_id = t AND r.is_system AND r.key IN ('owner', 'manager')
      ON CONFLICT DO NOTHING;
  END LOOP;
  PERFORM set_config('app.tenant_id', '', true);
END $$;
