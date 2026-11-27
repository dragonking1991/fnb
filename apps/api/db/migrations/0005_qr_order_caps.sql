-- 0005 guest QR ordering caps.
-- The API serialises QR submissions per table (advisory lock) and counts that
-- table's recent and still-unconfirmed QR orders before accepting another one;
-- this partial index keeps that count cheap in a table shared by all tenants.
CREATE INDEX orders_qr_table_recent
  ON orders (tenant_id, table_id, created_at DESC)
  WHERE source = 'qr';
