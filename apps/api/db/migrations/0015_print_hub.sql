-- Sprint 3.1: print hub — every ticket, bill and receipt is a job that exactly
-- one hub device claims, so nothing prints twice when several hubs are online.
-- Sprint 3.2: kitchen tickets are split per station (kitchen / bar).

-- ---------------------------------------------------------------------------
-- Stations: where a category's dishes are made
-- ---------------------------------------------------------------------------
ALTER TABLE menu_categories
  ADD COLUMN station text NOT NULL DEFAULT 'kitchen' CHECK (station IN ('kitchen', 'bar'));
GRANT UPDATE (station) ON menu_categories TO fnb_app;

-- ---------------------------------------------------------------------------
-- Print jobs. Copy 1 is the original; every reprint gets the next number and
-- is printed with it ("REPRINT #n"), so a second receipt is never mistaken
-- for a new sale. A claim is final.
-- ---------------------------------------------------------------------------
CREATE TABLE print_jobs (
  id                uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id         uuid NOT NULL,
  branch_id         uuid NOT NULL,
  kind              text NOT NULL CHECK (kind IN ('kitchen_ticket', 'bill', 'receipt')),
  -- Rounds the document covers, sorted (same set = same document).
  order_ids         uuid[] NOT NULL CHECK (cardinality(order_ids) BETWEEN 1 AND 50),
  copy              smallint NOT NULL DEFAULT 1 CHECK (copy BETWEEN 1 AND 20),
  -- Null for automatic jobs without a person (guest QR rounds, bank transfers).
  requested_by      uuid,
  claimed_by        uuid,
  claimed_device_id uuid,
  claimed_at        timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CHECK ((claimed_by IS NULL) = (claimed_at IS NULL)),
  CHECK (claimed_device_id IS NULL OR claimed_at IS NOT NULL),
  UNIQUE (tenant_id, kind, order_ids, copy),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id),
  FOREIGN KEY (tenant_id, requested_by) REFERENCES users (tenant_id, id),
  FOREIGN KEY (tenant_id, claimed_by) REFERENCES users (tenant_id, id),
  FOREIGN KEY (tenant_id, claimed_device_id) REFERENCES devices (tenant_id, id)
);
SELECT app.apply_tenant_rls('print_jobs', 'branch_id');
CREATE INDEX print_jobs_pending ON print_jobs (tenant_id, branch_id, created_at)
  WHERE claimed_at IS NULL;

-- Jobs are filed by the API and claimed once; nothing else changes them.
GRANT SELECT,
      INSERT (tenant_id, branch_id, kind, order_ids, copy, requested_by),
      UPDATE (claimed_by, claimed_device_id, claimed_at)
  ON print_jobs TO fnb_app;

CREATE FUNCTION app.guard_print_jobs() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    IF TG_OP = 'INSERT' THEN
      IF NEW.claimed_at IS NOT NULL THEN
        RAISE EXCEPTION 'a new print job is unclaimed' USING ERRCODE = 'FN409';
      END IF;
      IF NEW.order_ids IS DISTINCT FROM ARRAY(SELECT DISTINCT unnest(NEW.order_ids) ORDER BY 1) THEN
        RAISE EXCEPTION 'print job rounds are sorted and distinct' USING ERRCODE = 'FN409';
      END IF;
      IF (SELECT count(*) FROM public.orders o
           WHERE o.tenant_id = NEW.tenant_id AND o.branch_id = NEW.branch_id
             AND o.id = ANY (NEW.order_ids)) <> cardinality(NEW.order_ids) THEN
        RAISE EXCEPTION 'print job rounds belong to its branch' USING ERRCODE = 'FN409';
      END IF;
      RETURN NEW;
    END IF;
    IF OLD.claimed_at IS NOT NULL THEN
      RAISE EXCEPTION 'print job is already claimed' USING ERRCODE = 'FN409';
    END IF;
    IF NEW.claimed_by IS NULL THEN
      RAISE EXCEPTION 'a claim names the hub user' USING ERRCODE = 'FN409';
    END IF;
    NEW.claimed_at := now();
    RETURN NEW;
  END
  $$;
CREATE TRIGGER print_jobs_guard BEFORE INSERT OR UPDATE ON print_jobs
  FOR EACH ROW EXECUTE FUNCTION app.guard_print_jobs();
