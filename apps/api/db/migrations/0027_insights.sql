-- Read-only insight graph (docs/vn/INSIGHTS_GRAPH.md). Grants the view to existing
-- system owners and managers, matching DEFAULT_ROLE_PERMISSIONS for new tenants.
DO $$ DECLARE t uuid; BEGIN
  FOR t IN SELECT id FROM tenants LOOP
    PERFORM set_config('app.tenant_id', t::text, true);
    INSERT INTO role_permissions (tenant_id, role_id, permission)
      SELECT t, r.id, 'insight.view' FROM roles r
      WHERE r.tenant_id = t AND r.is_system AND r.key IN ('owner', 'manager') ON CONFLICT DO NOTHING;
  END LOOP;
  PERFORM set_config('app.tenant_id', '', true);
END $$;
