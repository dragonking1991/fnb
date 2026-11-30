-- 0007 floor administration: branches, areas, tables and printable QR codes.
--
-- A table's QR token is kept twice: its SHA-256 (what the public order page
-- resolves) and an AES-256-GCM ciphertext (key outside the database, bound to
-- tenant + table by associated data) so managers can reprint codes without
-- rotating them. Rotating replaces both and the old printed code stops working.

ALTER TABLE dining_tables
  ADD COLUMN qr_token_ciphertext bytea CHECK (octet_length(qr_token_ciphertext) BETWEEN 29 AND 256),
  ADD CONSTRAINT dining_tables_qr_ciphertext_needs_hash
    CHECK (qr_token_ciphertext IS NULL OR qr_token_hash IS NOT NULL);
GRANT UPDATE (qr_token_ciphertext) ON dining_tables TO fnb_app;

-- A ciphertext only ever describes the current token: a rotation that does
-- not provide a new one (an ad-hoc script, a future code path) clears the
-- stale copy instead of leaving a printable code that no longer resolves.
CREATE FUNCTION app.clear_stale_qr_ciphertext() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.qr_token_hash IS DISTINCT FROM OLD.qr_token_hash
     AND NEW.qr_token_ciphertext IS NOT DISTINCT FROM OLD.qr_token_ciphertext THEN
    NEW.qr_token_ciphertext := NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER dining_tables_qr_ciphertext
  BEFORE UPDATE OF qr_token_hash, qr_token_ciphertext ON dining_tables
  FOR EACH ROW EXECUTE FUNCTION app.clear_stale_qr_ciphertext();

-- Empty areas can be removed; tables keep their history and only lose the area.
GRANT DELETE ON areas TO fnb_app;

-- Names are printed on receipts and kitchen tickets (ESC/POS): no control
-- characters, whatever the code path. The API sanitises them first.
ALTER TABLE branches
  ADD CONSTRAINT branches_name_plain CHECK (name !~ '[[:cntrl:]]'),
  ADD CONSTRAINT branches_address_plain CHECK (address !~ '[[:cntrl:]]');
ALTER TABLE areas ADD CONSTRAINT areas_name_plain CHECK (name !~ '[[:cntrl:]]');

-- "T1" and "t1" are the same table to staff and guests.
CREATE UNIQUE INDEX branches_name_ci ON branches (tenant_id, lower(name));
CREATE UNIQUE INDEX areas_name_ci ON areas (tenant_id, branch_id, lower(name));
CREATE UNIQUE INDEX dining_tables_name_ci ON dining_tables (tenant_id, branch_id, lower(name));

-- Resource caps for the runtime role. The API checks them first, under a
-- lock, and answers `limit_reached`; these are the backstop. Keep the numbers
-- in sync with FLOOR_LIMITS in @fnb/contracts.
CREATE FUNCTION app.enforce_floor_caps() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  cap  integer;
  used integer;
BEGIN
  IF current_user <> 'fnb_app' THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'branches' THEN
    cap := 50;
    SELECT count(*) INTO used FROM public.branches WHERE tenant_id = NEW.tenant_id;
  ELSIF TG_TABLE_NAME = 'areas' THEN
    cap := 30;
    SELECT count(*) INTO used FROM public.areas
     WHERE tenant_id = NEW.tenant_id AND branch_id = NEW.branch_id;
  ELSE
    cap := 300;
    SELECT count(*) INTO used FROM public.dining_tables
     WHERE tenant_id = NEW.tenant_id AND branch_id = NEW.branch_id;
  END IF;
  IF used >= cap THEN
    RAISE EXCEPTION '% limit reached', TG_TABLE_NAME USING ERRCODE = 'FN409';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER branches_cap BEFORE INSERT ON branches
  FOR EACH ROW EXECUTE FUNCTION app.enforce_floor_caps();
CREATE TRIGGER areas_cap BEFORE INSERT ON areas
  FOR EACH ROW EXECUTE FUNCTION app.enforce_floor_caps();
CREATE TRIGGER dining_tables_cap BEFORE INSERT ON dining_tables
  FOR EACH ROW EXECUTE FUNCTION app.enforce_floor_caps();

-- Nothing new starts in a deactivated branch. Deactivation holds the branch
-- row (FOR UPDATE) while it checks the branch is idle; FOR SHARE here waits
-- for it and then re-reads the row, so the idle check cannot race new work.
CREATE FUNCTION app.require_active_branch() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM public.branches
   WHERE tenant_id = NEW.tenant_id AND id = NEW.branch_id AND is_active
     FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'branch is inactive' USING ERRCODE = 'FN409';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER orders_active_branch BEFORE INSERT ON orders
  FOR EACH ROW EXECUTE FUNCTION app.require_active_branch();
CREATE TRIGGER table_sessions_active_branch BEFORE INSERT ON table_sessions
  FOR EACH ROW EXECUTE FUNCTION app.require_active_branch();
CREATE TRIGGER shifts_active_branch BEFORE INSERT ON shifts
  FOR EACH ROW EXECUTE FUNCTION app.require_active_branch();
