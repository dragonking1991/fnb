-- 0009 menu management: option groups, branch prices and sold-out flags.
--
-- Options ("Tuỳ chọn": size, sugar, ice, toppings…) belong to shared groups
-- with a min/max rule; products are linked to whole groups. The catalog is
-- one list for the whole store; each branch may override a product's price
-- and mark products or options sold out.
--
-- Prices stay server-authoritative down to the database: the name and price
-- of an order line or of one of its options are always copied from the
-- catalog by the triggers below, whatever the caller sends, and a line's
-- options must fit their groups' rules when the transaction commits.

-- Existing rows are reshaped below as the table owner: lift FORCE RLS meanwhile.
ALTER TABLE menu_categories NO FORCE ROW LEVEL SECURITY;
ALTER TABLE products NO FORCE ROW LEVEL SECURITY;
ALTER TABLE modifiers NO FORCE ROW LEVEL SECURITY;
ALTER TABLE product_modifiers NO FORCE ROW LEVEL SECURITY;
ALTER TABLE branches NO FORCE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- Names are unique ignoring case ("Trà đào" = "trà đào"): staff, guests and
-- voice ordering pick items by name. Older duplicates get a " (2)" suffix;
-- active items keep their name.
-- ---------------------------------------------------------------------------
UPDATE menu_categories c
   SET name = left(c.name, 60 - length(d.n::text) - 3) || ' (' || d.n || ')'
  FROM (SELECT id, row_number() OVER (PARTITION BY tenant_id, lower(name)
                                      ORDER BY is_active DESC, sort_order, id) AS n
          FROM menu_categories) d
 WHERE d.id = c.id AND d.n > 1;
CREATE UNIQUE INDEX menu_categories_name_ci ON menu_categories (tenant_id, lower(name));

UPDATE products p
   SET name = left(p.name, 120 - length(d.n::text) - 3) || ' (' || d.n || ')'
  FROM (SELECT id, row_number() OVER (PARTITION BY tenant_id, lower(name)
                                      ORDER BY is_active DESC, created_at, id) AS n
          FROM products) d
 WHERE d.id = p.id AND d.n > 1;
CREATE UNIQUE INDEX products_name_ci ON products (tenant_id, lower(name));

-- Empty categories can be removed (the products foreign key protects the rest).
GRANT DELETE ON menu_categories TO fnb_app;

-- ---------------------------------------------------------------------------
-- Option groups
-- ---------------------------------------------------------------------------
CREATE TABLE modifier_groups (
  id         uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id  uuid NOT NULL REFERENCES tenants (id),
  name       text NOT NULL CHECK (length(name) BETWEEN 1 AND 60 AND name !~ '[[:cntrl:]]'),
  min_select integer NOT NULL DEFAULT 0 CHECK (min_select BETWEEN 0 AND 10),
  max_select integer NOT NULL DEFAULT 1 CHECK (max_select BETWEEN 1 AND 10),
  sort_order integer NOT NULL DEFAULT 0,
  is_active  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (min_select <= max_select),
  UNIQUE (tenant_id, id)
);
CREATE UNIQUE INDEX modifier_groups_name_ci ON modifier_groups (tenant_id, lower(name));

-- Options of older data (no groups yet) join one optional group per tenant.
ALTER TABLE modifiers
  ADD COLUMN group_id uuid,
  ADD COLUMN sort_order integer NOT NULL DEFAULT 0,
  ADD COLUMN is_active boolean NOT NULL DEFAULT true;
INSERT INTO modifier_groups (tenant_id, name, min_select, max_select)
SELECT DISTINCT tenant_id, 'Tuỳ chọn', 0, 10 FROM modifiers;
UPDATE modifiers m SET group_id = g.id FROM modifier_groups g WHERE g.tenant_id = m.tenant_id;
UPDATE modifiers m
   SET name = left(m.name, 60 - length(d.n::text) - 3) || ' (' || d.n || ')'
  FROM (SELECT id, row_number() OVER (PARTITION BY tenant_id, group_id, lower(name) ORDER BY id) AS n
          FROM modifiers) d
 WHERE d.id = m.id AND d.n > 1;
-- The group is fixed for life: order history quotes options under their group.
ALTER TABLE modifiers
  ALTER COLUMN group_id SET NOT NULL,
  ADD CONSTRAINT modifiers_group_fk FOREIGN KEY (tenant_id, group_id)
    REFERENCES modifier_groups (tenant_id, id);
CREATE UNIQUE INDEX modifiers_name_ci ON modifiers (tenant_id, group_id, lower(name));

-- Products offer whole groups, shown in the groups' store-wide order.
CREATE TABLE product_modifier_groups (
  tenant_id  uuid NOT NULL,
  product_id uuid NOT NULL,
  group_id   uuid NOT NULL,
  PRIMARY KEY (tenant_id, product_id, group_id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES products (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, group_id) REFERENCES modifier_groups (tenant_id, id) ON DELETE CASCADE
);
CREATE INDEX product_modifier_groups_group ON product_modifier_groups (tenant_id, group_id);
INSERT INTO product_modifier_groups (tenant_id, product_id, group_id)
SELECT DISTINCT pm.tenant_id, pm.product_id, m.group_id
  FROM product_modifiers pm
  JOIN modifiers m ON m.tenant_id = pm.tenant_id AND m.id = pm.modifier_id;
DROP TABLE product_modifiers;

-- ---------------------------------------------------------------------------
-- Per-branch overrides. A row only exists while it differs from the store
-- default (the API removes rows that return to it).
-- ---------------------------------------------------------------------------
CREATE TABLE branch_products (
  tenant_id    uuid NOT NULL,
  branch_id    uuid NOT NULL,
  product_id   uuid NOT NULL,
  -- NULL = the store price.
  price_vnd    bigint CHECK (price_vnd BETWEEN 0 AND 1000000000),
  is_available boolean NOT NULL DEFAULT true,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  updated_by   uuid,
  PRIMARY KEY (tenant_id, branch_id, product_id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES products (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, updated_by) REFERENCES users (tenant_id, id)
);
INSERT INTO branch_products (tenant_id, branch_id, product_id, is_available)
SELECT p.tenant_id, b.id, p.id, false
  FROM products p JOIN branches b ON b.tenant_id = p.tenant_id
 WHERE NOT p.is_available;
ALTER TABLE products DROP COLUMN is_available;

CREATE TABLE branch_modifiers (
  tenant_id    uuid NOT NULL,
  branch_id    uuid NOT NULL,
  modifier_id  uuid NOT NULL,
  is_available boolean NOT NULL DEFAULT true,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  updated_by   uuid,
  PRIMARY KEY (tenant_id, branch_id, modifier_id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id),
  FOREIGN KEY (tenant_id, modifier_id) REFERENCES modifiers (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, updated_by) REFERENCES users (tenant_id, id)
);
INSERT INTO branch_modifiers (tenant_id, branch_id, modifier_id, is_available)
SELECT m.tenant_id, b.id, m.id, false
  FROM modifiers m JOIN branches b ON b.tenant_id = m.tenant_id
 WHERE NOT m.is_available;
ALTER TABLE modifiers DROP COLUMN is_available;

ALTER TABLE menu_categories FORCE ROW LEVEL SECURITY;
ALTER TABLE products FORCE ROW LEVEL SECURITY;
ALTER TABLE modifiers FORCE ROW LEVEL SECURITY;
ALTER TABLE branches FORCE ROW LEVEL SECURITY;
SELECT app.apply_tenant_rls('modifier_groups');
SELECT app.apply_tenant_rls('product_modifier_groups');
SELECT app.apply_tenant_rls('branch_products', 'branch_id');
SELECT app.apply_tenant_rls('branch_modifiers', 'branch_id');

GRANT SELECT, INSERT, UPDATE (name, min_select, max_select, sort_order, is_active)
  ON modifier_groups TO fnb_app;
GRANT UPDATE (sort_order, is_active) ON modifiers TO fnb_app;
GRANT SELECT, INSERT, DELETE ON product_modifier_groups TO fnb_app;
GRANT SELECT, INSERT, UPDATE (price_vnd, is_available, updated_at, updated_by), DELETE
  ON branch_products TO fnb_app;
GRANT SELECT, INSERT, UPDATE (is_available, updated_at, updated_by), DELETE
  ON branch_modifiers TO fnb_app;
GRANT SELECT, INSERT, UPDATE
  ON modifier_groups, product_modifier_groups, branch_products, branch_modifiers TO fnb_platform;

-- ---------------------------------------------------------------------------
-- The catalog belongs to the whole store: the runtime role may only change it
-- in a context covering every branch (branch staff only set their branch's
-- prices and sold-out flags). The API checks this first; this is the backstop.
-- ---------------------------------------------------------------------------
CREATE FUNCTION app.require_store_wide() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF current_user = 'fnb_app'
     AND COALESCE(pg_catalog.current_setting('app.all_branches', true), '') <> 'on' THEN
    RAISE EXCEPTION 'the menu is managed for the whole store' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER menu_categories_store_wide BEFORE INSERT OR UPDATE OR DELETE ON menu_categories
  FOR EACH STATEMENT EXECUTE FUNCTION app.require_store_wide();
CREATE TRIGGER products_store_wide BEFORE INSERT OR UPDATE OR DELETE ON products
  FOR EACH STATEMENT EXECUTE FUNCTION app.require_store_wide();
CREATE TRIGGER modifier_groups_store_wide BEFORE INSERT OR UPDATE OR DELETE ON modifier_groups
  FOR EACH STATEMENT EXECUTE FUNCTION app.require_store_wide();
CREATE TRIGGER modifiers_store_wide BEFORE INSERT OR UPDATE OR DELETE ON modifiers
  FOR EACH STATEMENT EXECUTE FUNCTION app.require_store_wide();
CREATE TRIGGER product_modifier_groups_store_wide
  BEFORE INSERT OR UPDATE OR DELETE ON product_modifier_groups
  FOR EACH STATEMENT EXECUTE FUNCTION app.require_store_wide();

-- Resource caps for the runtime role. The API checks them first, under a
-- lock, and answers `limit_reached`; these are the backstop. Keep the numbers
-- in sync with MENU_LIMITS in @fnb/contracts.
CREATE FUNCTION app.enforce_menu_caps() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  cap  integer;
  used integer;
BEGIN
  IF current_user <> 'fnb_app' THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'menu_categories' THEN
    cap := 100;
    SELECT count(*) INTO used FROM public.menu_categories WHERE tenant_id = NEW.tenant_id;
  ELSIF TG_TABLE_NAME = 'products' THEN
    cap := 1000;
    SELECT count(*) INTO used FROM public.products WHERE tenant_id = NEW.tenant_id;
  ELSIF TG_TABLE_NAME = 'modifier_groups' THEN
    cap := 100;
    SELECT count(*) INTO used FROM public.modifier_groups WHERE tenant_id = NEW.tenant_id;
  ELSIF TG_TABLE_NAME = 'modifiers' THEN
    cap := 30;
    SELECT count(*) INTO used FROM public.modifiers
     WHERE tenant_id = NEW.tenant_id AND group_id = NEW.group_id;
  ELSE
    cap := 10;
    SELECT count(*) INTO used FROM public.product_modifier_groups
     WHERE tenant_id = NEW.tenant_id AND product_id = NEW.product_id;
  END IF;
  IF used >= cap THEN
    RAISE EXCEPTION '% limit reached', TG_TABLE_NAME USING ERRCODE = 'FN409';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER menu_categories_cap BEFORE INSERT ON menu_categories
  FOR EACH ROW EXECUTE FUNCTION app.enforce_menu_caps();
CREATE TRIGGER products_cap BEFORE INSERT ON products
  FOR EACH ROW EXECUTE FUNCTION app.enforce_menu_caps();
CREATE TRIGGER modifier_groups_cap BEFORE INSERT ON modifier_groups
  FOR EACH ROW EXECUTE FUNCTION app.enforce_menu_caps();
CREATE TRIGGER modifiers_cap BEFORE INSERT ON modifiers
  FOR EACH ROW EXECUTE FUNCTION app.enforce_menu_caps();
CREATE TRIGGER product_modifier_groups_cap BEFORE INSERT ON product_modifier_groups
  FOR EACH ROW EXECUTE FUNCTION app.enforce_menu_caps();

-- ---------------------------------------------------------------------------
-- Order lines and their options are priced by the database.
-- ---------------------------------------------------------------------------
ALTER TABLE order_item_modifiers
  ADD COLUMN group_name_snapshot text
    CHECK (length(group_name_snapshot) BETWEEN 1 AND 60 AND group_name_snapshot !~ '[[:cntrl:]]');
-- An option is picked at most once per line (also the lookup index for totals).
CREATE UNIQUE INDEX order_item_modifiers_line
  ON order_item_modifiers (tenant_id, order_item_id, modifier_id);

-- Name and price come from the catalog (branch price first); hidden, sold-out
-- and hidden-category products cannot be ordered.
CREATE FUNCTION app.price_order_item() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v record;
BEGIN
  SELECT p.name,
         COALESCE(bp.price_vnd, p.price_vnd) AS price,
         p.is_active AND c.is_active AND COALESCE(bp.is_available, true) AS orderable
    INTO v
    FROM public.products p
    JOIN public.menu_categories c ON c.tenant_id = p.tenant_id AND c.id = p.category_id
    LEFT JOIN public.branch_products bp
      ON bp.tenant_id = p.tenant_id AND bp.branch_id = NEW.branch_id AND bp.product_id = p.id
   WHERE p.tenant_id = NEW.tenant_id AND p.id = NEW.product_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'product does not exist' USING ERRCODE = 'foreign_key_violation';
  END IF;
  IF NOT v.orderable THEN
    RAISE EXCEPTION 'product is not available' USING ERRCODE = 'FN409';
  END IF;
  NEW.name_snapshot := v.name;
  NEW.unit_price_vnd := v.price;
  RETURN NEW;
END;
$$;

CREATE TRIGGER order_items_price BEFORE INSERT ON order_items
  FOR EACH ROW EXECUTE FUNCTION app.price_order_item();

-- An option must be offered for the line's product (active group linked to
-- it), active and not sold out in the branch; it is added before the kitchen
-- starts the line, once.
CREATE FUNCTION app.price_order_item_modifier() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v record;
BEGIN
  SELECT m.name, m.price_vnd, g.name AS group_name, i.kitchen_status,
         m.is_active AND g.is_active AND COALESCE(bm.is_available, true) AS orderable
    INTO v
    FROM public.order_items i
    JOIN public.modifiers m ON m.tenant_id = i.tenant_id AND m.id = NEW.modifier_id
    JOIN public.modifier_groups g ON g.tenant_id = m.tenant_id AND g.id = m.group_id
    JOIN public.product_modifier_groups pg
      ON pg.tenant_id = i.tenant_id AND pg.product_id = i.product_id AND pg.group_id = g.id
    LEFT JOIN public.branch_modifiers bm
      ON bm.tenant_id = m.tenant_id AND bm.branch_id = i.branch_id AND bm.modifier_id = m.id
   WHERE i.tenant_id = NEW.tenant_id AND i.branch_id = NEW.branch_id AND i.id = NEW.order_item_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'option is not offered for this item' USING ERRCODE = 'FN409';
  END IF;
  IF NOT v.orderable THEN
    RAISE EXCEPTION 'option is not available' USING ERRCODE = 'FN409';
  END IF;
  IF v.kitchen_status <> 'pending' THEN
    RAISE EXCEPTION 'the kitchen already started this item' USING ERRCODE = 'FN409';
  END IF;
  NEW.name_snapshot := v.name;
  NEW.group_name_snapshot := v.group_name;
  NEW.price_vnd := v.price_vnd;
  NEW.quantity := 1;
  RETURN NEW;
END;
$$;

CREATE TRIGGER order_item_modifiers_price BEFORE INSERT ON order_item_modifiers
  FOR EACH ROW EXECUTE FUNCTION app.price_order_item_modifier();

-- At commit, every active group of the line's product holds between its
-- minimum and maximum number of picked options.
CREATE FUNCTION app.check_order_item_options() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_item uuid;
BEGIN
  IF TG_TABLE_NAME = 'order_items' THEN
    v_item := NEW.id;
  ELSE
    v_item := NEW.order_item_id;
  END IF;
  PERFORM 1
     FROM public.order_items i
     JOIN public.product_modifier_groups pg
       ON pg.tenant_id = i.tenant_id AND pg.product_id = i.product_id
     JOIN public.modifier_groups g
       ON g.tenant_id = pg.tenant_id AND g.id = pg.group_id AND g.is_active
    WHERE i.tenant_id = NEW.tenant_id AND i.id = v_item AND i.kitchen_status <> 'voided'
      AND (SELECT count(*) FROM public.order_item_modifiers om
             JOIN public.modifiers m ON m.tenant_id = om.tenant_id AND m.id = om.modifier_id
            WHERE om.tenant_id = i.tenant_id AND om.order_item_id = i.id AND m.group_id = g.id)
          NOT BETWEEN g.min_select AND g.max_select;
  IF FOUND THEN
    RAISE EXCEPTION 'options do not match the item''s rules' USING ERRCODE = 'FN422';
  END IF;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER order_items_options AFTER INSERT ON order_items
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION app.check_order_item_options();
CREATE CONSTRAINT TRIGGER order_item_modifiers_options AFTER INSERT ON order_item_modifiers
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION app.check_order_item_options();

-- Options are added in bulk: recompute each order's bill once per statement
-- instead of once per option row.
CREATE FUNCTION app.touch_orders_of_options() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE public.orders o SET updated_at = now()
   WHERE o.id IN (SELECT i.order_id
                    FROM changed c
                    JOIN public.order_items i ON i.tenant_id = c.tenant_id AND i.id = c.order_item_id);
  RETURN NULL;
END;
$$;

DROP TRIGGER order_item_modifiers_touch ON order_item_modifiers;
CREATE TRIGGER order_item_modifiers_touch_insert AFTER INSERT ON order_item_modifiers
  REFERENCING NEW TABLE AS changed
  FOR EACH STATEMENT EXECUTE FUNCTION app.touch_orders_of_options();
CREATE TRIGGER order_item_modifiers_touch_delete AFTER DELETE ON order_item_modifiers
  REFERENCING OLD TABLE AS changed
  FOR EACH STATEMENT EXECUTE FUNCTION app.touch_orders_of_options();
