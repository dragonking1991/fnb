-- Online booking (M3.3): a public per-branch booking page.
-- The link is a capability like a table QR: only its hash resolves the page and
-- the copy managers can re-open is encrypted with a key kept outside the database.

-- Online bookings have no staff author; the source says where a booking came from.
ALTER TABLE appointments
  ALTER COLUMN created_by DROP NOT NULL,
  ADD COLUMN source text NOT NULL DEFAULT 'staff' CHECK (source IN ('staff', 'online')),
  ADD CONSTRAINT appointments_author_matches_source
    CHECK ((source = 'staff') = (created_by IS NOT NULL));
GRANT INSERT (source) ON appointments TO fnb_app;
CREATE INDEX appointments_online_customer ON appointments (tenant_id, customer_id, starts_at)
  WHERE source = 'online';
CREATE INDEX appointments_online_created ON appointments (tenant_id, branch_id, created_at)
  WHERE source = 'online';

CREATE TABLE booking_links (
  tenant_id         uuid NOT NULL,
  branch_id         uuid NOT NULL,
  token_hash        bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
  token_ciphertext  bytea NOT NULL CHECK (octet_length(token_ciphertext) BETWEEN 29 AND 256),
  is_enabled        boolean NOT NULL DEFAULT true,
  version           integer NOT NULL DEFAULT 1 CHECK (version > 0),
  rotated_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, branch_id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id)
);
SELECT app.apply_tenant_rls('booking_links', 'branch_id');
GRANT SELECT, INSERT (tenant_id, branch_id, token_hash, token_ciphertext),
  UPDATE (token_hash, token_ciphertext, is_enabled, version, rotated_at)
  ON booking_links TO fnb_app;
CREATE POLICY lookup_read ON booking_links FOR SELECT TO fnb_lookup USING (true);
GRANT SELECT (tenant_id, branch_id, token_hash, is_enabled) ON booking_links TO fnb_lookup;

-- Unknown, rotated, disabled and suspended links all look the same to callers.
CREATE FUNCTION app.resolve_booking_token(p_token_hash bytea)
  RETURNS TABLE (tenant_id uuid, branch_id uuid, tenant_status text)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = ''
  AS $$
    SELECT l.tenant_id, l.branch_id, t.status
      FROM public.booking_links l
      JOIN public.branches b ON b.tenant_id = l.tenant_id AND b.id = l.branch_id
      JOIN public.tenants t ON t.id = l.tenant_id
     WHERE l.token_hash = p_token_hash AND l.is_enabled AND b.is_active
  $$;
SELECT app.publish_lookup('app.resolve_booking_token(bytea)');

DO $$
DECLARE t uuid;
BEGIN
  FOR t IN SELECT id FROM tenants LOOP
    PERFORM set_config('app.tenant_id', t::text, true);
    INSERT INTO role_permissions (tenant_id, role_id, permission)
      SELECT t, r.id, 'booking.manage' FROM roles r
      WHERE r.tenant_id = t AND r.is_system AND r.key IN ('owner', 'manager')
      ON CONFLICT DO NOTHING;
  END LOOP;
  PERFORM set_config('app.tenant_id', '', true);
END $$;
