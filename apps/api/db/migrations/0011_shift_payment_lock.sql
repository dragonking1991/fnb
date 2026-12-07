-- Closing a drawer and posting its payment must not race. The lock is held
-- until the payment ledger and the order's totals have both been committed.
CREATE OR REPLACE FUNCTION app.guard_payments() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  DECLARE v_status text;
  BEGIN
    IF NEW.shift_id IS NOT NULL THEN
      SELECT status INTO v_status FROM public.shifts
       WHERE tenant_id = NEW.tenant_id AND branch_id = NEW.branch_id AND id = NEW.shift_id
       FOR UPDATE;
      IF v_status IS DISTINCT FROM 'open' THEN
        RAISE EXCEPTION 'shift is closed or unavailable' USING ERRCODE = 'FN409';
      END IF;
    END IF;
    RETURN NEW;
  END
  $$;

CREATE INDEX payments_branch_created_at ON payments (tenant_id, branch_id, created_at);
CREATE INDEX orders_branch_closed_at_paid ON orders (tenant_id, branch_id, closed_at)
  WHERE status = 'paid';
