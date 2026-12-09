CREATE TABLE clinical_consents (
  tenant_id uuid NOT NULL, branch_id uuid NOT NULL, customer_id uuid NOT NULL,
  granted boolean NOT NULL, version integer NOT NULL CHECK (version > 0),
  PRIMARY KEY (tenant_id, branch_id, customer_id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id),
  FOREIGN KEY (tenant_id, customer_id) REFERENCES customers (tenant_id, id)
);
CREATE TABLE clinical_consent_events (
  id uuid PRIMARY KEY DEFAULT uuidv7(), tenant_id uuid NOT NULL, branch_id uuid NOT NULL,
  customer_id uuid NOT NULL, version integer NOT NULL, granted boolean NOT NULL,
  method text NOT NULL CHECK (method IN ('written', 'verbal')),
  evidence text NOT NULL CHECK (length(evidence) BETWEEN 3 AND 200 AND evidence !~ '[[:cntrl:]]'),
  actor_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, branch_id, customer_id, version),
  FOREIGN KEY (tenant_id, branch_id, customer_id) REFERENCES clinical_consents (tenant_id, branch_id, customer_id),
  FOREIGN KEY (tenant_id, actor_id) REFERENCES users (tenant_id, id)
);
CREATE TABLE clinical_notes (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL, branch_id uuid NOT NULL, customer_id uuid NOT NULL,
  ciphertext bytea NOT NULL CHECK (octet_length(ciphertext) BETWEEN 30 AND 20000),
  author_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, branch_id, customer_id) REFERENCES clinical_consents (tenant_id, branch_id, customer_id),
  FOREIGN KEY (tenant_id, author_id) REFERENCES users (tenant_id, id)
);
ALTER TABLE appointments ADD CONSTRAINT appointment_customer_unique
  UNIQUE (tenant_id, branch_id, customer_id, id);
CREATE TABLE clinical_recalls (
  id uuid PRIMARY KEY DEFAULT uuidv7(), tenant_id uuid NOT NULL, branch_id uuid NOT NULL, customer_id uuid NOT NULL,
  due_on date NOT NULL, appointment_id uuid, created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, branch_id, customer_id, due_on),
  FOREIGN KEY (tenant_id, branch_id, customer_id) REFERENCES clinical_consents (tenant_id, branch_id, customer_id),
  FOREIGN KEY (tenant_id, branch_id, customer_id, appointment_id)
    REFERENCES appointments (tenant_id, branch_id, customer_id, id),
  FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('clinical_consents', 'branch_id');
SELECT app.apply_tenant_rls('clinical_consent_events', 'branch_id');
SELECT app.apply_tenant_rls('clinical_notes', 'branch_id');
SELECT app.apply_tenant_rls('clinical_recalls', 'branch_id');
CREATE INDEX clinical_notes_page ON clinical_notes (tenant_id, branch_id, customer_id, id);
CREATE INDEX clinical_recalls_page ON clinical_recalls (tenant_id, branch_id, due_on, id);
GRANT SELECT, INSERT ON clinical_consents TO fnb_app;
GRANT UPDATE (granted, version) ON clinical_consents TO fnb_app;
GRANT SELECT, INSERT ON clinical_consent_events, clinical_notes TO fnb_app;
GRANT SELECT, INSERT (tenant_id, branch_id, customer_id, due_on, created_by),
  UPDATE (appointment_id) ON clinical_recalls TO fnb_app;
DO $$ DECLARE t uuid; BEGIN
  FOR t IN SELECT id FROM tenants LOOP
    PERFORM set_config('app.tenant_id', t::text, true);
    INSERT INTO role_permissions (tenant_id, role_id, permission)
      SELECT t, r.id, p FROM roles r CROSS JOIN unnest(ARRAY['patient_record.view', 'patient_record.edit',
        'patient_record.consent', 'recall.manage']) p
      WHERE r.tenant_id = t AND r.is_system AND r.key = 'owner' ON CONFLICT DO NOTHING;
  END LOOP;
  PERFORM set_config('app.tenant_id', '', true);
END $$;
