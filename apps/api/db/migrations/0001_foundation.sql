-- 0001 foundation: privileges, tenant context, identity & access control,
-- module/text customisation, audit log, idempotency.
--
-- Security model (see docs/SECURITY.md §Data isolation):
--   * Every tenant table has tenant_id, ENABLE + FORCE row level security and
--     a policy bound to app.current_tenant_id() (fail closed: unset → no rows).
--   * Branch-scoped tables add a RESTRICTIVE policy on app.branch_allowed().
--   * The API connects as fnb_app (NOSUPERUSER, NOBYPASSRLS, owns nothing) and
--     sets context with set_config(..., is_local => true) per transaction.
--   * Cross-tenant lookups that must run before a context exists (login, QR
--     token, webhook endpoint) are narrow SECURITY DEFINER functions owned by
--     the NOLOGIN role fnb_lookup.

-- ---------------------------------------------------------------------------
-- Privileges: nothing for PUBLIC
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  EXECUTE format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database());
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO fnb_app, fnb_platform', current_database());
END
$$;

REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO fnb_app, fnb_platform, fnb_lookup;

CREATE SCHEMA app;
REVOKE ALL ON SCHEMA app FROM PUBLIC;
GRANT USAGE ON SCHEMA app TO fnb_app, fnb_platform, fnb_lookup;
ALTER DEFAULT PRIVILEGES IN SCHEMA app REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- ---------------------------------------------------------------------------
-- Request context accessors
-- ---------------------------------------------------------------------------
CREATE FUNCTION app.current_tenant_id() RETURNS uuid
  LANGUAGE sql STABLE PARALLEL SAFE
  AS $$ SELECT NULLIF(pg_catalog.current_setting('app.tenant_id', true), '')::uuid $$;

CREATE FUNCTION app.current_user_id() RETURNS uuid
  LANGUAGE sql STABLE PARALLEL SAFE
  AS $$ SELECT NULLIF(pg_catalog.current_setting('app.user_id', true), '')::uuid $$;

CREATE FUNCTION app.branch_allowed(p_branch_id uuid) RETURNS boolean
  LANGUAGE sql STABLE PARALLEL SAFE
  AS $$
    SELECT COALESCE(pg_catalog.current_setting('app.all_branches', true), '') = 'on'
        OR p_branch_id = ANY (
             COALESCE(NULLIF(pg_catalog.current_setting('app.branch_ids', true), '')::uuid[], '{}'::uuid[])
           )
  $$;

GRANT EXECUTE ON FUNCTION app.current_tenant_id(), app.current_user_id(), app.branch_allowed(uuid)
  TO fnb_app, fnb_platform, fnb_lookup;

-- Migration-time helper (not callable by runtime roles).
CREATE FUNCTION app.apply_tenant_rls(p_table regclass, p_branch_column text DEFAULT NULL) RETURNS void
  LANGUAGE plpgsql
  AS $$
  BEGIN
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', p_table);
    EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', p_table);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %s USING (tenant_id = (SELECT app.current_tenant_id())) '
      'WITH CHECK (tenant_id = (SELECT app.current_tenant_id()))', p_table);
    IF p_branch_column IS NOT NULL THEN
      EXECUTE format(
        'CREATE POLICY branch_scope ON %s AS RESTRICTIVE TO fnb_app, fnb_platform '
        'USING (app.branch_allowed(%I)) WITH CHECK (app.branch_allowed(%I))',
        p_table, p_branch_column, p_branch_column);
    END IF;
  END
  $$;

-- Append-only guard for ledgers (payments, audit log, stock movements…).
CREATE FUNCTION app.forbid_mutation() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = 'FN409';
  END
  $$;

CREATE FUNCTION app.make_append_only(p_table regclass) RETURNS void
  LANGUAGE plpgsql
  AS $$
  BEGIN
    EXECUTE format(
      'CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON %s FOR EACH ROW EXECUTE FUNCTION app.forbid_mutation()',
      p_table);
    EXECUTE format(
      'CREATE TRIGGER append_only_truncate BEFORE TRUNCATE ON %s FOR EACH STATEMENT EXECUTE FUNCTION app.forbid_mutation()',
      p_table);
  END
  $$;

-- ---------------------------------------------------------------------------
-- Tenancy
-- ---------------------------------------------------------------------------
CREATE TABLE tenants (
  id             uuid PRIMARY KEY DEFAULT uuidv7(),
  code           text NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9][a-z0-9-]{2,30}$'),
  name           text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  plan           text NOT NULL DEFAULT 'core' CHECK (plan IN ('core', 'standard', 'pro')),
  status         text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  config_version bigint NOT NULL DEFAULT 1,
  created_at     timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenants FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_self_read ON tenants FOR SELECT TO fnb_app
  USING (id = (SELECT app.current_tenant_id()));
CREATE POLICY tenant_self_bump ON tenants FOR UPDATE TO fnb_app
  USING (id = (SELECT app.current_tenant_id())) WITH CHECK (id = (SELECT app.current_tenant_id()));
CREATE POLICY platform_all ON tenants TO fnb_platform USING (true) WITH CHECK (true);
CREATE POLICY lookup_read ON tenants FOR SELECT TO fnb_lookup USING (true);
-- Plan/status are platform-owned: tenants can read them but never change them.
GRANT SELECT ON tenants TO fnb_app, fnb_lookup;
GRANT UPDATE (config_version) ON tenants TO fnb_app;
GRANT SELECT, INSERT, UPDATE ON tenants TO fnb_platform;

CREATE TABLE branches (
  id         uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id  uuid NOT NULL REFERENCES tenants (id),
  name       text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  address    text CHECK (length(address) <= 300),
  timezone   text NOT NULL DEFAULT 'Asia/Ho_Chi_Minh' CHECK (length(timezone) <= 60),
  is_active  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, name)
);
SELECT app.apply_tenant_rls('branches', 'id');
CREATE POLICY lookup_read ON branches FOR SELECT TO fnb_lookup USING (true);
GRANT SELECT ON branches TO fnb_lookup;
GRANT SELECT, INSERT, UPDATE (name, address, timezone, is_active) ON branches TO fnb_app;

-- ---------------------------------------------------------------------------
-- Identity & access control
-- ---------------------------------------------------------------------------
CREATE TABLE users (
  id                  uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id           uuid NOT NULL REFERENCES tenants (id),
  username            text NOT NULL CHECK (username ~ '^[a-z0-9._-]{3,40}$'),
  display_name        text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 80 AND display_name !~ '[[:cntrl:]]'),
  password_hash       text NOT NULL CHECK (password_hash LIKE '$argon2id$%'),
  all_branches        boolean NOT NULL DEFAULT false,
  status              text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  password_changed_at timestamptz NOT NULL DEFAULT now(),
  created_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, username),
  UNIQUE (tenant_id, id)
);
SELECT app.apply_tenant_rls('users');
GRANT SELECT, INSERT, UPDATE (display_name, password_hash, password_changed_at, status, all_branches)
  ON users TO fnb_app;

CREATE TABLE roles (
  id         uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id  uuid NOT NULL REFERENCES tenants (id),
  key        text NOT NULL CHECK (key ~ '^[a-z][a-z0-9_]{1,39}$'),
  name       text NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  is_system  boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, key),
  UNIQUE (tenant_id, id)
);
SELECT app.apply_tenant_rls('roles');
GRANT SELECT, INSERT, UPDATE (name) ON roles TO fnb_app;

CREATE TABLE role_permissions (
  tenant_id  uuid NOT NULL,
  role_id    uuid NOT NULL,
  permission text NOT NULL CHECK (permission ~ '^[a-z_]+\.[a-z_]+$'),
  PRIMARY KEY (tenant_id, role_id, permission),
  FOREIGN KEY (tenant_id, role_id) REFERENCES roles (tenant_id, id) ON DELETE CASCADE
);
SELECT app.apply_tenant_rls('role_permissions');
GRANT SELECT, INSERT, DELETE ON role_permissions TO fnb_app;

CREATE TABLE user_roles (
  tenant_id  uuid NOT NULL,
  user_id    uuid NOT NULL,
  role_id    uuid NOT NULL,
  granted_by uuid,
  granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, user_id, role_id),
  FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, role_id) REFERENCES roles (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, granted_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('user_roles');
GRANT SELECT, INSERT, DELETE ON user_roles TO fnb_app;

CREATE TABLE user_branches (
  tenant_id uuid NOT NULL,
  user_id   uuid NOT NULL,
  branch_id uuid NOT NULL,
  PRIMARY KEY (tenant_id, user_id, branch_id),
  FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id) ON DELETE CASCADE
);
SELECT app.apply_tenant_rls('user_branches');
GRANT SELECT, INSERT, DELETE ON user_branches TO fnb_app;

-- Refresh-token sessions (rotation + reuse detection, RFC 9700 §4.14).
CREATE TABLE auth_sessions (
  id            uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id     uuid NOT NULL,
  user_id       uuid NOT NULL,
  device_id     uuid,
  user_agent    text CHECK (length(user_agent) <= 300),
  ip            inet,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL,
  revoked_at    timestamptz,
  revoke_reason text CHECK (revoke_reason IN ('logout', 'reuse_detected', 'admin', 'password_changed')),
  CHECK ((revoked_at IS NULL) = (revoke_reason IS NULL)),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE
);
SELECT app.apply_tenant_rls('auth_sessions');
GRANT SELECT, INSERT, UPDATE (last_seen_at, revoked_at, revoke_reason) ON auth_sessions TO fnb_app;

CREATE TABLE refresh_tokens (
  id         uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id  uuid NOT NULL,
  session_id uuid NOT NULL,
  token_hash bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
  created_at timestamptz NOT NULL DEFAULT now(),
  used_at    timestamptz,
  FOREIGN KEY (tenant_id, session_id) REFERENCES auth_sessions (tenant_id, id) ON DELETE CASCADE
);
SELECT app.apply_tenant_rls('refresh_tokens');
GRANT SELECT, INSERT, UPDATE (used_at) ON refresh_tokens TO fnb_app;

-- Enrolled devices (POS tablet, waiter phone, KDS, print hub).
CREATE TABLE devices (
  id                   uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id            uuid NOT NULL,
  branch_id            uuid NOT NULL,
  name                 text NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  kind                 text NOT NULL CHECK (kind IN ('pos', 'waiter', 'kds', 'hub', 'owner')),
  status               text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'revoked')),
  public_key           bytea,
  enrollment_code_hash bytea CHECK (octet_length(enrollment_code_hash) = 32),
  enrolled_at          timestamptz,
  revoked_at           timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, branch_id, id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id)
);
SELECT app.apply_tenant_rls('devices', 'branch_id');
GRANT SELECT, INSERT, UPDATE (name, status, public_key, enrollment_code_hash, enrolled_at, revoked_at)
  ON devices TO fnb_app;

-- ---------------------------------------------------------------------------
-- Per-tenant customisation: modules and UI texts
-- ---------------------------------------------------------------------------
CREATE TABLE tenant_modules (
  tenant_id  uuid NOT NULL REFERENCES tenants (id),
  module_key text NOT NULL CHECK (module_key ~ '^[a-z_]{2,40}$'),
  enabled    boolean NOT NULL,
  settings   jsonb NOT NULL DEFAULT '{}'
             CHECK (jsonb_typeof(settings) = 'object' AND pg_column_size(settings) <= 8192),
  sort_order integer CHECK (sort_order BETWEEN 0 AND 1000),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  PRIMARY KEY (tenant_id, module_key),
  FOREIGN KEY (tenant_id, updated_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('tenant_modules');
GRANT SELECT, INSERT, UPDATE (enabled, settings, sort_order, updated_at, updated_by) ON tenant_modules TO fnb_app;

-- Plain-text overrides only. Sign-in, error and payment texts are locked
-- (anti-phishing); markup and control characters are rejected.
CREATE TABLE tenant_texts (
  tenant_id  uuid NOT NULL REFERENCES tenants (id),
  locale     text NOT NULL CHECK (locale IN ('vi', 'en')),
  key        text NOT NULL CHECK (
               length(key) <= 120
               AND key ~ '^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9_]+)+$'
               AND key !~ '^(auth|errors|payments)\.'
             ),
  value      text NOT NULL CHECK (
               length(value) BETWEEN 1 AND 200 AND value !~ '[<>]' AND value !~ '[[:cntrl:]]'
             ),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  PRIMARY KEY (tenant_id, locale, key),
  FOREIGN KEY (tenant_id, updated_by) REFERENCES users (tenant_id, id)
);
SELECT app.apply_tenant_rls('tenant_texts');
GRANT SELECT, INSERT, UPDATE (value, updated_at, updated_by), DELETE ON tenant_texts TO fnb_app;

-- ---------------------------------------------------------------------------
-- Audit log (append-only) and idempotency keys
-- ---------------------------------------------------------------------------
CREATE TABLE audit_log (
  id          uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id   uuid NOT NULL REFERENCES tenants (id),
  branch_id   uuid,
  actor_type  text NOT NULL CHECK (actor_type IN ('user', 'system', 'webhook', 'guest', 'platform')),
  actor_id    uuid,
  action      text NOT NULL CHECK (action ~ '^[a-z_]+(\.[a-z_]+)+$'),
  entity_type text CHECK (length(entity_type) <= 60),
  entity_id   text CHECK (length(entity_id) <= 100),
  data        jsonb NOT NULL DEFAULT '{}' CHECK (pg_column_size(data) <= 16384),
  ip          inet,
  request_id  text CHECK (length(request_id) <= 64),
  created_at  timestamptz NOT NULL DEFAULT now()
);
SELECT app.apply_tenant_rls('audit_log');
SELECT app.make_append_only('audit_log');
CREATE INDEX audit_log_tenant_time ON audit_log (tenant_id, created_at DESC);
GRANT SELECT, INSERT ON audit_log TO fnb_app;

CREATE TABLE idempotency_keys (
  tenant_id    uuid NOT NULL REFERENCES tenants (id),
  scope        text NOT NULL CHECK (length(scope) BETWEEN 1 AND 100),
  key          text NOT NULL CHECK (key ~ '^[A-Za-z0-9_-]{16,64}$'),
  request_hash bytea NOT NULL CHECK (octet_length(request_hash) = 32),
  response     jsonb,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, scope, key)
);
SELECT app.apply_tenant_rls('idempotency_keys');
GRANT SELECT, INSERT, UPDATE (response) ON idempotency_keys TO fnb_app;

-- ---------------------------------------------------------------------------
-- Pre-context lookups (SECURITY DEFINER, empty search_path, minimal output)
-- ---------------------------------------------------------------------------
CREATE FUNCTION app.resolve_tenant(p_code text)
  RETURNS TABLE (tenant_id uuid, status text)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = ''
  AS $$ SELECT t.id, t.status FROM public.tenants t WHERE t.code = p_code $$;

-- Hands a lookup function to the NOLOGIN owner fnb_lookup and exposes it to
-- the API role only. fnb_lookup can read exactly the tables granted to it.
CREATE FUNCTION app.publish_lookup(p_function regprocedure) RETURNS void
  LANGUAGE plpgsql
  AS $$
  BEGIN
    GRANT CREATE ON SCHEMA app TO fnb_lookup;
    EXECUTE format('ALTER FUNCTION %s OWNER TO fnb_lookup', p_function);
    REVOKE CREATE ON SCHEMA app FROM fnb_lookup;
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', p_function);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO fnb_app', p_function);
  END
  $$;

SELECT app.publish_lookup('app.resolve_tenant(text)');
