-- KL-06: a claim is a 2-minute lease. The hub confirms with printed_at once the
-- paper is out; a claim nobody confirms (lost response, crashed hub) goes back
-- to the queue, at most three claims per job so a hub that cannot confirm does
-- not print forever.
-- KL-07: jobs older than 90 days are purged by the API's retention job.
ALTER TABLE print_jobs
  ADD COLUMN printed_at timestamptz,
  ADD COLUMN claims smallint NOT NULL DEFAULT 0 CHECK (claims BETWEEN 0 AND 3),
  ADD CONSTRAINT print_jobs_printed_claimed CHECK (printed_at IS NULL OR claimed_at IS NOT NULL);

-- Jobs claimed before leases existed were printed (that was the only outcome).
ALTER TABLE print_jobs DISABLE TRIGGER print_jobs_guard;
DO $$ DECLARE t uuid; BEGIN
  FOR t IN SELECT id FROM tenants LOOP
    PERFORM set_config('app.tenant_id', t::text, true);
    UPDATE print_jobs SET printed_at = claimed_at, claims = 1 WHERE claimed_at IS NOT NULL;
  END LOOP;
  PERFORM set_config('app.tenant_id', '', true);
END $$;
ALTER TABLE print_jobs ENABLE TRIGGER print_jobs_guard;

GRANT UPDATE (printed_at), DELETE ON print_jobs TO fnb_app;

CREATE OR REPLACE FUNCTION app.guard_print_jobs() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    IF TG_OP = 'DELETE' THEN
      IF OLD.created_at >= now() - interval '90 days' THEN
        RAISE EXCEPTION 'print jobs are kept for 90 days' USING ERRCODE = 'FN409';
      END IF;
      RETURN OLD;
    END IF;
    IF TG_OP = 'INSERT' THEN
      IF NEW.claimed_at IS NOT NULL OR NEW.printed_at IS NOT NULL OR NEW.claims <> 0 THEN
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
    IF OLD.printed_at IS NOT NULL THEN
      RAISE EXCEPTION 'print job is already printed' USING ERRCODE = 'FN409';
    END IF;
    NEW.claims := OLD.claims;
    IF NEW.printed_at IS NOT NULL THEN
      -- Confirmation: only by the device holding the claim, nothing else changes.
      IF OLD.claimed_at IS NULL
         OR NEW.claimed_by IS DISTINCT FROM OLD.claimed_by
         OR NEW.claimed_device_id IS DISTINCT FROM OLD.claimed_device_id
         OR NEW.claimed_at IS DISTINCT FROM OLD.claimed_at THEN
        RAISE EXCEPTION 'only the claiming hub confirms a print' USING ERRCODE = 'FN409';
      END IF;
      NEW.printed_at := now();
      RETURN NEW;
    END IF;
    IF OLD.claimed_at IS NOT NULL
       AND (OLD.claimed_at > now() - interval '2 minutes' OR OLD.claims >= 3) THEN
      RAISE EXCEPTION 'print job is already claimed' USING ERRCODE = 'FN409';
    END IF;
    IF NEW.claimed_by IS NULL THEN
      RAISE EXCEPTION 'a claim names the hub user' USING ERRCODE = 'FN409';
    END IF;
    NEW.claimed_at := now();
    NEW.claims := OLD.claims + 1;
    RETURN NEW;
  END
  $$;
DROP TRIGGER print_jobs_guard ON print_jobs;
CREATE TRIGGER print_jobs_guard BEFORE INSERT OR UPDATE OR DELETE ON print_jobs
  FOR EACH ROW EXECUTE FUNCTION app.guard_print_jobs();

-- Unconfirmed claims whose lease ran out are offered again.
CREATE INDEX print_jobs_unprinted ON print_jobs (tenant_id, branch_id, created_at)
  WHERE printed_at IS NULL;
CREATE INDEX print_jobs_created ON print_jobs (tenant_id, created_at);

-- Active tenants, paged by id, for the retention job (ids only; the job then
-- works per tenant under RLS, so no print data is read across tenants).
CREATE FUNCTION app.retention_tenants(p_after uuid, p_limit integer)
  RETURNS TABLE (tenant_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = ''
  AS $$
    SELECT t.id FROM public.tenants t
     WHERE t.status = 'active' AND (p_after IS NULL OR t.id > p_after)
     ORDER BY t.id
     LIMIT least(greatest(p_limit, 1), 500)
  $$;
SELECT app.publish_lookup('app.retention_tenants(uuid,integer)');
