-- 0006 staff & role administration.
-- The API may create, rename and delete *custom* roles and edit their
-- permissions. System roles (owner, manager, …) stay platform-managed: the
-- runtime role can neither create, rename, delete nor change their
-- permissions, even if application code has a bug. Migrations (fnb_owner) and
-- provisioning (fnb_platform) can still evolve them, e.g. when a permission ships.

GRANT DELETE ON roles TO fnb_app;

CREATE FUNCTION app.guard_roles() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF current_user <> 'fnb_app' THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.is_system OR NEW.key !~ '^custom_[a-z0-9]{8,32}$' THEN
      RAISE EXCEPTION 'only custom roles can be created' USING ERRCODE = 'FN422';
    END IF;
    RETURN NEW;
  END IF;
  IF OLD.is_system THEN
    RAISE EXCEPTION 'system roles are platform-managed' USING ERRCODE = 'FN409';
  END IF;
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (SELECT 1 FROM user_roles ur WHERE ur.tenant_id = OLD.tenant_id AND ur.role_id = OLD.id) THEN
      RAISE EXCEPTION 'role is still assigned' USING ERRCODE = 'FN409';
    END IF;
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER roles_guard
  BEFORE INSERT OR UPDATE OR DELETE ON roles
  FOR EACH ROW EXECUTE FUNCTION app.guard_roles();

CREATE FUNCTION app.guard_system_role_permissions() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  target_tenant uuid;
  target_role   uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    target_tenant := OLD.tenant_id;
    target_role := OLD.role_id;
  ELSE
    target_tenant := NEW.tenant_id;
    target_role := NEW.role_id;
  END IF;
  IF current_user = 'fnb_app' AND EXISTS (
    SELECT 1 FROM roles r WHERE r.tenant_id = target_tenant AND r.id = target_role AND r.is_system
  ) THEN
    RAISE EXCEPTION 'system role permissions are platform-managed' USING ERRCODE = 'FN409';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER role_permissions_guard
  BEFORE INSERT OR DELETE ON role_permissions
  FOR EACH ROW EXECUTE FUNCTION app.guard_system_role_permissions();
