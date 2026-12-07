-- One-time enrollment codes expire quickly; enrolled apps authenticate with
-- a separate random device secret, stored only as a SHA-256 hash here.
ALTER TABLE devices
  ADD COLUMN enrollment_expires_at timestamptz,
  ADD COLUMN device_secret_hash bytea CHECK (
    device_secret_hash IS NULL OR octet_length(device_secret_hash) = 32
  );

CREATE UNIQUE INDEX devices_active_enrollment_code
  ON devices (tenant_id, enrollment_code_hash)
  WHERE enrollment_code_hash IS NOT NULL;

ALTER TABLE auth_sessions
  ADD CONSTRAINT auth_sessions_device_fk
  FOREIGN KEY (tenant_id, device_id) REFERENCES devices (tenant_id, id);

GRANT UPDATE (enrollment_expires_at, device_secret_hash) ON devices TO fnb_app;
