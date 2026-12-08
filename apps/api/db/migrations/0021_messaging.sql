-- Customer messaging (M3.1/M3.2): a transactional outbox fed by appointment changes.
-- Rows hold no message text or phone number: the dispatcher renders an approved
-- template from current data at send time, so edits and opt-outs always win.
CREATE TABLE message_outbox (
  id             uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id      uuid NOT NULL,
  branch_id      uuid NOT NULL,
  customer_id    uuid NOT NULL,
  appointment_id uuid,
  template       text NOT NULL CHECK (template IN
                   ('appointment_confirmed', 'appointment_reminder', 'appointment_cancelled')),
  dedupe_key     text NOT NULL CHECK (length(dedupe_key) BETWEEN 1 AND 200),
  send_after     timestamptz NOT NULL,
  -- Never delivered after this instant (e.g. once the appointment has started).
  expires_at     timestamptz NOT NULL,
  status         text NOT NULL DEFAULT 'queued'
                 CHECK (status IN ('queued', 'sending', 'sent', 'failed', 'cancelled', 'skipped')),
  attempts       smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 10),
  locked_until   timestamptz,
  last_error     text CHECK (length(last_error) <= 200 AND last_error !~ '[[:cntrl:]]'),
  provider_ref   text CHECK (length(provider_ref) <= 200 AND provider_ref !~ '[[:cntrl:]]'),
  sent_at        timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'sent') = (sent_at IS NOT NULL)),
  CHECK ((status = 'sending') = (locked_until IS NOT NULL)),
  UNIQUE (tenant_id, dedupe_key),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id),
  FOREIGN KEY (tenant_id, customer_id) REFERENCES customers (tenant_id, id),
  FOREIGN KEY (tenant_id, appointment_id) REFERENCES appointments (tenant_id, id)
);
SELECT app.apply_tenant_rls('message_outbox', 'branch_id');
CREATE INDEX message_outbox_page ON message_outbox (tenant_id, branch_id, id);
CREATE INDEX message_outbox_due ON message_outbox (send_after) WHERE status IN ('queued', 'sending');
CREATE INDEX message_outbox_sent ON message_outbox (tenant_id, sent_at) WHERE status = 'sent';
CREATE INDEX message_outbox_appointment ON message_outbox (tenant_id, appointment_id)
  WHERE status = 'queued';
GRANT SELECT, INSERT (tenant_id, branch_id, customer_id, appointment_id, template, dedupe_key,
  send_after, expires_at),
  UPDATE (status, attempts, locked_until, last_error, provider_ref, sent_at, send_after)
  ON message_outbox TO fnb_app;
-- The dispatcher discovers due work across tenants through a lookup that only reveals tenant ids.
CREATE POLICY lookup_read ON message_outbox FOR SELECT TO fnb_lookup USING (true);
GRANT SELECT (tenant_id, status, send_after, locked_until) ON message_outbox TO fnb_lookup;

CREATE FUNCTION app.guard_message_outbox() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    IF OLD.status NOT IN ('queued', 'sending') THEN
      RAISE EXCEPTION 'message is final' USING ERRCODE = 'FN409';
    END IF;
    RETURN NEW;
  END
  $$;
CREATE TRIGGER message_outbox_final BEFORE UPDATE ON message_outbox
  FOR EACH ROW EXECUTE FUNCTION app.guard_message_outbox();

-- Quiet hours are [start, end) in the branch's local time; start = end disables them.
CREATE FUNCTION app.outside_quiet_hours(p_at timestamptz, p_tz text, p_start int, p_end int)
  RETURNS boolean
  LANGUAGE sql STABLE
  AS $$
    SELECT CASE
      WHEN p_start = p_end THEN true
      WHEN p_start > p_end THEN NOT (h >= p_start OR h < p_end)
      ELSE NOT (h >= p_start AND h < p_end)
    END
    FROM (SELECT extract(hour FROM p_at AT TIME ZONE p_tz)::int AS h) local
  $$;

-- Moves a reminder earlier (never later) until it leaves quiet hours.
CREATE FUNCTION app.before_quiet_hours(p_at timestamptz, p_tz text, p_start int, p_end int)
  RETURNS timestamptz
  LANGUAGE plpgsql STABLE
  AS $$
  DECLARE t timestamptz := p_at;
  BEGIN
    FOR i IN 1..96 LOOP
      EXIT WHEN app.outside_quiet_hours(t, p_tz, p_start, p_end);
      t := t - interval '15 minutes';
    END LOOP;
    RETURN t;
  END
  $$;
GRANT EXECUTE ON FUNCTION app.outside_quiet_hours(timestamptz, text, int, int),
  app.before_quiet_hours(timestamptz, text, int, int) TO fnb_app;

-- Written in the same transaction as the appointment change: a booking can never
-- commit without its messages, and a move/cancel withdraws the stale reminder.
CREATE FUNCTION app.enqueue_appointment_messages() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  DECLARE
    enabled   boolean;
    settings  jsonb;
    consent   boolean;
    tz        text;
    lead      integer;
    q_start   integer;
    q_end     integer;
    remind_at timestamptz;
    changed   boolean := TG_OP = 'INSERT'
      OR OLD.starts_at IS DISTINCT FROM NEW.starts_at
      OR OLD.customer_id IS DISTINCT FROM NEW.customer_id
      OR OLD.status IS DISTINCT FROM NEW.status;
  BEGIN
    IF NOT changed THEN
      RETURN NULL;
    END IF;
    IF TG_OP = 'UPDATE' THEN
      UPDATE message_outbox SET status = 'cancelled'
       WHERE tenant_id = NEW.tenant_id AND appointment_id = NEW.id AND status = 'queued'
         AND template IN ('appointment_confirmed', 'appointment_reminder');
    END IF;
    SELECT m.enabled, m.settings INTO enabled, settings
      FROM tenant_modules m
     WHERE m.tenant_id = NEW.tenant_id AND m.module_key = 'reminders';
    IF NOT coalesce(enabled, false) OR NEW.starts_at <= now() THEN
      RETURN NULL;
    END IF;
    SELECT c.messaging_consent INTO consent
      FROM customers c WHERE c.tenant_id = NEW.tenant_id AND c.id = NEW.customer_id;
    IF NOT coalesce(consent, false) THEN
      RETURN NULL;
    END IF;

    IF NEW.status = 'booked' THEN
      INSERT INTO message_outbox (tenant_id, branch_id, customer_id, appointment_id, template,
                                  dedupe_key, send_after, expires_at)
        VALUES (NEW.tenant_id, NEW.branch_id, NEW.customer_id, NEW.id, 'appointment_confirmed',
                format('appt:%s:confirmed:%s', NEW.id, NEW.version), now(), NEW.starts_at)
        ON CONFLICT DO NOTHING;
      SELECT b.timezone INTO tz FROM branches b
       WHERE b.tenant_id = NEW.tenant_id AND b.id = NEW.branch_id;
      lead    := coalesce((settings ->> 'leadMinutes')::int, 1440);
      q_start := coalesce((settings ->> 'quietStartHour')::int, 21);
      q_end   := coalesce((settings ->> 'quietEndHour')::int, 8);
      remind_at := app.before_quiet_hours(NEW.starts_at - make_interval(mins => lead),
                                          tz, q_start, q_end);
      -- Bookings made inside the lead window get the confirmation only.
      IF remind_at > now() THEN
        INSERT INTO message_outbox (tenant_id, branch_id, customer_id, appointment_id, template,
                                    dedupe_key, send_after, expires_at)
          VALUES (NEW.tenant_id, NEW.branch_id, NEW.customer_id, NEW.id, 'appointment_reminder',
                  format('appt:%s:reminder:%s', NEW.id, NEW.version), remind_at, NEW.starts_at)
          ON CONFLICT DO NOTHING;
      END IF;
    ELSIF NEW.status = 'cancelled' AND TG_OP = 'UPDATE' AND OLD.status <> 'cancelled' THEN
      INSERT INTO message_outbox (tenant_id, branch_id, customer_id, appointment_id, template,
                                  dedupe_key, send_after, expires_at)
        VALUES (NEW.tenant_id, NEW.branch_id, NEW.customer_id, NEW.id, 'appointment_cancelled',
                format('appt:%s:cancelled', NEW.id), now(), NEW.starts_at)
        ON CONFLICT DO NOTHING;
    END IF;
    RETURN NULL;
  END
  $$;
CREATE TRIGGER appointments_enqueue_messages AFTER INSERT OR UPDATE ON appointments
  FOR EACH ROW EXECUTE FUNCTION app.enqueue_appointment_messages();

-- Tenants with due (or abandoned in-flight) messages; no message data leaves the function.
CREATE FUNCTION app.message_due_tenants(p_limit integer)
  RETURNS TABLE (tenant_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = ''
  AS $$
    SELECT DISTINCT o.tenant_id
      FROM public.message_outbox o
      JOIN public.tenants t ON t.id = o.tenant_id AND t.status = 'active'
     WHERE (o.status = 'queued' AND o.send_after <= now())
        OR (o.status = 'sending' AND o.locked_until < now())
     LIMIT least(greatest(p_limit, 1), 100)
  $$;
SELECT app.publish_lookup('app.message_due_tenants(integer)');

-- Existing system roles receive the new permissions; custom roles remain opt-in.
DO $$
DECLARE t uuid;
BEGIN
  FOR t IN SELECT id FROM tenants LOOP
    PERFORM set_config('app.tenant_id', t::text, true);
    INSERT INTO role_permissions (tenant_id, role_id, permission)
      SELECT t, r.id, p FROM roles r
      CROSS JOIN unnest(ARRAY['message.view', 'message.manage']) p
      WHERE r.tenant_id = t AND r.is_system AND r.key IN ('owner', 'manager')
      ON CONFLICT DO NOTHING;
  END LOOP;
  PERFORM set_config('app.tenant_id', '', true);
END $$;
