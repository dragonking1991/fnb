ALTER TABLE tenants
  ADD COLUMN industry_key text NOT NULL DEFAULT 'fnb'
    CHECK (industry_key IN ('fnb', 'spa', 'clinic', 'fitness', 'services'));
