-- 0008 kitchen progress.
--
-- Many shops take payment before cooking (counter service, QR orders), so the
-- kitchen must keep moving a paid order's lines to "ready" and "served". A
-- closed order stays frozen for everything else: on a paid order only
-- kitchen_status may change and never to "voided" (that is a refund).
--
-- The kitchen's moves are enforced here too, mirroring KITCHEN_TRANSITIONS in
-- @fnb/contracts: one step back undoes a mis-tap, "served" is final (a served
-- dish cannot be queued again to be cooked for free) and lines of an order
-- that staff have not confirmed yet cannot be started.

CREATE OR REPLACE FUNCTION app.guard_order_items() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  DECLARE
    v_status text;
  BEGIN
    SELECT o.status INTO v_status FROM public.orders o WHERE o.id = NEW.order_id;
    IF v_status = 'cancelled' THEN
      RAISE EXCEPTION 'order is closed' USING ERRCODE = 'FN409';
    END IF;
    IF TG_OP = 'INSERT' THEN
      IF v_status = 'paid' THEN
        RAISE EXCEPTION 'order is closed' USING ERRCODE = 'FN409';
      END IF;
      RETURN NEW;
    END IF;

    IF OLD.kitchen_status = 'voided' THEN
      RAISE EXCEPTION 'voided items are final' USING ERRCODE = 'FN409';
    END IF;
    IF v_status = 'paid' AND (
         NEW.kitchen_status = 'voided'
         OR to_jsonb(NEW) - 'kitchen_status' IS DISTINCT FROM to_jsonb(OLD) - 'kitchen_status'
       ) THEN
      RAISE EXCEPTION 'order is closed' USING ERRCODE = 'FN409';
    END IF;
    IF NEW.kitchen_status <> OLD.kitchen_status AND NEW.kitchen_status <> 'voided' THEN
      IF v_status = 'pending_confirmation' THEN
        RAISE EXCEPTION 'order is not confirmed' USING ERRCODE = 'FN409';
      END IF;
      IF (OLD.kitchen_status, NEW.kitchen_status) NOT IN (
           ('pending', 'preparing'), ('pending', 'ready'),
           ('preparing', 'pending'), ('preparing', 'ready'),
           ('ready', 'preparing'), ('ready', 'served')
         ) THEN
        RAISE EXCEPTION 'kitchen move not allowed' USING ERRCODE = 'FN409';
      END IF;
    END IF;
    RETURN NEW;
  END
  $$;

-- Kitchen progress does not change what is owed, so it no longer touches the
-- order (which recomputes money and refuses any change to a paid order).
DROP TRIGGER order_items_touch ON order_items;
CREATE TRIGGER order_items_touch AFTER INSERT OR DELETE
  ON order_items FOR EACH ROW EXECUTE FUNCTION app.touch_order();
CREATE TRIGGER order_items_touch_money AFTER UPDATE OF quantity, unit_price_vnd, kitchen_status
  ON order_items FOR EACH ROW
  WHEN (OLD.quantity IS DISTINCT FROM NEW.quantity
        OR OLD.unit_price_vnd IS DISTINCT FROM NEW.unit_price_vnd
        OR (OLD.kitchen_status = 'voided') IS DISTINCT FROM (NEW.kitchen_status = 'voided'))
  EXECUTE FUNCTION app.touch_order();
