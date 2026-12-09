-- KL-04: a round holding only free items (total 0, no discount) can be closed as
-- paid by the API instead of hanging the table. Same function as 0013 except for
-- the closing condition.
CREATE OR REPLACE FUNCTION app.guard_orders() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  DECLARE
    v_money record;
  BEGIN
    IF TG_OP = 'INSERT' THEN
      IF NEW.status NOT IN ('open', 'pending_confirmation') THEN
        RAISE EXCEPTION 'invalid initial order status' USING ERRCODE = 'FN422';
      END IF;
      NEW.subtotal_vnd := 0;
      NEW.discount_vnd := 0;
      NEW.tax_vnd := 0;
      NEW.total_vnd := 0;
      NEW.paid_vnd := 0;
      NEW.version := 1;
      NEW.closed_at := NULL;
      RETURN NEW;
    END IF;

    IF OLD.status IN ('paid', 'cancelled') THEN
      RAISE EXCEPTION 'order is closed' USING ERRCODE = 'FN409';
    END IF;
    IF NEW.discount_vnd IS DISTINCT FROM OLD.discount_vnd THEN
      IF NOT EXISTS (
           SELECT 1 FROM public.order_discounts d
            WHERE d.tenant_id = OLD.tenant_id AND d.order_id = OLD.id
              AND d.amount_vnd = NEW.discount_vnd AND d.xact_id = pg_current_xact_id()
         ) THEN
        RAISE EXCEPTION 'discount change is not recorded' USING ERRCODE = 'FN409';
      END IF;
    END IF;

    v_money := app.order_money(OLD.id);
    NEW.id := OLD.id;
    NEW.tenant_id := OLD.tenant_id;
    NEW.branch_id := OLD.branch_id;
    NEW.code := OLD.code;
    NEW.created_at := OLD.created_at;
    NEW.subtotal_vnd := v_money.subtotal_vnd;
    NEW.tax_vnd := 0; -- VAT rules: see docs/ROADMAP.md (e-invoice phase)
    IF NEW.discount_vnd > NEW.subtotal_vnd THEN
      RAISE EXCEPTION 'discount exceeds subtotal' USING ERRCODE = 'FN422';
    END IF;
    NEW.total_vnd := NEW.subtotal_vnd - NEW.discount_vnd + NEW.tax_vnd;
    NEW.paid_vnd := v_money.paid_vnd;
    -- The bill version changes whenever the amount due changes (total or paid),
    -- which invalidates any VietQR intent issued for the previous balance.
    NEW.version := CASE
      WHEN NEW.total_vnd IS DISTINCT FROM OLD.total_vnd OR NEW.paid_vnd IS DISTINCT FROM OLD.paid_vnd
        THEN OLD.version + 1
      ELSE OLD.version
    END;
    -- A round with nothing to collect (fully discounted, or only free items) is
    -- closed as paid explicitly by the API, and only if it still has a live line.
    IF NEW.status <> 'cancelled' AND NEW.paid_vnd = NEW.total_vnd
       AND (NEW.total_vnd > 0 OR (NEW.status = 'paid' AND (
             NEW.discount_vnd > 0
             OR EXISTS (SELECT 1 FROM public.order_items i
                         WHERE i.tenant_id = OLD.tenant_id AND i.order_id = OLD.id
                           AND i.kitchen_status <> 'voided')))) THEN
      NEW.status := 'paid';
      NEW.closed_at := now();
    ELSIF NEW.status = 'paid' THEN
      RAISE EXCEPTION 'order is not fully paid' USING ERRCODE = 'FN409';
    END IF;
    NEW.updated_at := now();
    RETURN NEW;
  END
  $$;
