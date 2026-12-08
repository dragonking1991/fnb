CREATE OR REPLACE FUNCTION app.guard_cash_vouchers() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    -- Serialize inserts/decisions with blind shift closing.
    IF (SELECT s.status FROM public.shifts s
         WHERE s.tenant_id = NEW.tenant_id AND s.id = NEW.shift_id
         FOR UPDATE) IS DISTINCT FROM 'open' THEN
      RAISE EXCEPTION 'shift is closed' USING ERRCODE = 'FN409';
    END IF;
    IF TG_OP = 'INSERT' AND
       (NEW.status <> 'pending' OR NEW.approved_by IS NOT NULL OR NEW.confirmed_by IS NOT NULL) THEN
      RAISE EXCEPTION 'voucher must start pending' USING ERRCODE = 'FN409';
    END IF;
    IF TG_OP = 'UPDATE' THEN
      IF OLD.status <> 'pending' THEN
        RAISE EXCEPTION 'voucher is final' USING ERRCODE = 'FN409';
      END IF;
      IF NEW.kind IN ('in', 'out') AND
         (NEW.status NOT IN ('approved', 'rejected') OR NEW.approved_by IS NULL
          OR NEW.approved_at IS NULL OR NEW.approved_by = NEW.created_by) THEN
        RAISE EXCEPTION 'voucher requires another approver' USING ERRCODE = 'FN409';
      END IF;
    END IF;
    RETURN NEW;
  END
  $$;

CREATE INDEX cash_vouchers_branch_page ON cash_vouchers (tenant_id, branch_id, id);
