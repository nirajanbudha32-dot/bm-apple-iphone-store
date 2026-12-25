-- ============================================================================
-- GRN, VAT PURCHASE BILL, ACCOUNTING & REPORTING MODULE
-- ============================================================================
-- Non-destructive additive migration for existing multi-store database.
--
-- STRICT NON-MODIFICATION GUARANTEE:
--   Does NOT modify, rename, drop, or alter any existing table, column,
--   index, view, trigger, function, RLS policy, or existing data.
--   Reuses existing objects as-is:
--     Tables:    public.stores, public.vendors, public.stock, public.stock_lots
--     Functions: public.user_store_id(), public.is_admin(),
--                public.next_lot_no(), public.adjust_lot_qty(uuid, integer),
--                public.reconcile_store_stock(uuid)
--
-- Execution Order:
--   PART 1: GRN and Stock
--   PART 2: VAT Purchase Bill
--   PART 3: Accounting Entries
--   PART 4: Read-Only Reports
-- ============================================================================


-- ============================================================================
-- PART 1: GRN AND STOCK
-- ============================================================================

-- 1.1 GRN Header
CREATE TABLE IF NOT EXISTS public.grn_header (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grn_number        text NOT NULL,
  grn_date          date NOT NULL DEFAULT CURRENT_DATE,
  store_id          uuid NOT NULL REFERENCES public.stores(id) ON DELETE RESTRICT,
  vendor_id         uuid NOT NULL REFERENCES public.vendors(id) ON DELETE RESTRICT,
  purchase_order_id uuid NULL,
  received_by       text NOT NULL DEFAULT '',
  status            text NOT NULL DEFAULT 'draft',
  notes             text NOT NULL DEFAULT '',
  created_at        timestamptz NOT NULL DEFAULT now(),
  posted_at         timestamptz NULL,
  CONSTRAINT uq_grn_header_store_number UNIQUE (store_id, grn_number),
  CONSTRAINT chk_grn_header_status CHECK (status IN ('draft', 'posted', 'cancelled'))
);

CREATE INDEX IF NOT EXISTS idx_grn_header_store_date ON public.grn_header(store_id, grn_date);
CREATE INDEX IF NOT EXISTS idx_grn_header_vendor ON public.grn_header(vendor_id);
CREATE INDEX IF NOT EXISTS idx_grn_header_status ON public.grn_header(status);

-- 1.2 GRN Line
CREATE TABLE IF NOT EXISTS public.grn_line (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grn_id        uuid NOT NULL REFERENCES public.grn_header(id) ON DELETE CASCADE,
  item_id       uuid NOT NULL REFERENCES public.stock(id) ON DELETE RESTRICT,
  lot_or_batch  text NULL,
  imei_list     text[] NULL,
  qty_ordered   integer NULL,
  qty_received  integer NOT NULL,
  qty_accepted  integer NOT NULL DEFAULT 0,
  qty_rejected  integer NOT NULL DEFAULT 0,
  unit_cost     numeric NOT NULL DEFAULT 0,
  CONSTRAINT chk_grn_line_qty_ordered_nonneg CHECK (qty_ordered IS NULL OR qty_ordered >= 0),
  CONSTRAINT chk_grn_line_qty_received_nonneg CHECK (qty_received >= 0),
  CONSTRAINT chk_grn_line_qty_accepted_nonneg CHECK (qty_accepted >= 0),
  CONSTRAINT chk_grn_line_qty_rejected_nonneg CHECK (qty_rejected >= 0),
  CONSTRAINT chk_grn_line_qty_balance CHECK (qty_accepted + qty_rejected = qty_received),
  CONSTRAINT chk_grn_line_unit_cost_nonneg CHECK (unit_cost >= 0)
);

CREATE INDEX IF NOT EXISTS idx_grn_line_grn_id ON public.grn_line(grn_id);
CREATE INDEX IF NOT EXISTS idx_grn_line_item_id ON public.grn_line(item_id);

-- 1.3 Stock Movement Ledger (new table; current stock & stock_lots schemas unchanged)
CREATE TABLE IF NOT EXISTS public.stock_movement (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id              uuid NOT NULL REFERENCES public.stores(id) ON DELETE RESTRICT,
  item_id               uuid NOT NULL REFERENCES public.stock(id) ON DELETE RESTRICT,
  lot_id                uuid NULL REFERENCES public.stock_lots(id) ON DELETE RESTRICT,
  lot_no                text NOT NULL DEFAULT '',
  movement_type         text NOT NULL,
  source_type           text NOT NULL,
  source_id             uuid NOT NULL,
  source_line_id        uuid NULL,
  reverses_movement_id  uuid NULL REFERENCES public.stock_movement(id) ON DELETE RESTRICT,
  qty                   integer NOT NULL,
  signed_qty            integer GENERATED ALWAYS AS (
                          CASE WHEN movement_type = 'IN' THEN qty ELSE -qty END
                        ) STORED,
  unit_cost             numeric NOT NULL DEFAULT 0,
  total_cost            numeric GENERATED ALWAYS AS (ROUND(qty * unit_cost, 2)) STORED,
  imei_list             text[] NULL,
  movement_date         date NOT NULL DEFAULT CURRENT_DATE,
  notes                 text NOT NULL DEFAULT '',
  created_at            timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_stock_movement_type CHECK (movement_type IN ('IN', 'OUT')),
  CONSTRAINT chk_stock_movement_source_type CHECK (source_type IN ('GRN', 'GRN_CANCEL')),
  CONSTRAINT chk_stock_movement_qty_pos CHECK (qty > 0),
  CONSTRAINT chk_stock_movement_unit_cost_nonneg CHECK (unit_cost >= 0)
);

CREATE INDEX IF NOT EXISTS idx_stock_movement_store_item ON public.stock_movement(store_id, item_id);
CREATE INDEX IF NOT EXISTS idx_stock_movement_source ON public.stock_movement(source_type, source_id);
CREATE INDEX IF NOT EXISTS idx_stock_movement_lot ON public.stock_movement(lot_id);
CREATE INDEX IF NOT EXISTS idx_stock_movement_date ON public.stock_movement(movement_date);

-- 1.4 Helper: Per-store GRN number generator (GRN-0001, GRN-0002, ...)
CREATE OR REPLACE FUNCTION public.next_grn_number(p_store_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_max_num integer;
  v_candidate integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('next_grn_number_' || COALESCE(p_store_id::text, 'global')));

  SELECT COALESCE(MAX(
    CASE
      WHEN grn_number ~ '^GRN-\d+$' THEN SUBSTRING(grn_number FROM 5)::integer
      ELSE 0
    END
  ), 0) INTO v_max_num
  FROM public.grn_header
  WHERE store_id = p_store_id;

  v_candidate := v_max_num + 1;

  WHILE EXISTS (
    SELECT 1 FROM public.grn_header
    WHERE store_id = p_store_id
      AND grn_number = 'GRN-' || LPAD(v_candidate::text, 4, '0')
  ) LOOP
    v_candidate := v_candidate + 1;
  END LOOP;

  RETURN 'GRN-' || LPAD(v_candidate::text, 4, '0');
END;
$$;

-- 1.5 Immutability & validation triggers for GRN and Stock Movements

-- Prevent deleting or mutating stock_movement rows ("Never delete rows")
CREATE OR REPLACE FUNCTION public.fn_stock_movement_immutable()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'stock_movement is an append-only ledger; % is not allowed', TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS trg_10_stock_movement_immutable ON public.stock_movement;
CREATE TRIGGER trg_10_stock_movement_immutable
  BEFORE UPDATE OR DELETE ON public.stock_movement
  FOR EACH ROW EXECUTE FUNCTION public.fn_stock_movement_immutable();

-- Validate grn_line belongs to a draft GRN and item belongs to the GRN's store
CREATE OR REPLACE FUNCTION public.fn_grn_line_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_grn public.grn_header%ROWTYPE;
  v_item_store_id uuid;
  v_imei text;
  v_distinct_count integer;
BEGIN
  SELECT * INTO v_grn
  FROM public.grn_header
  WHERE id = COALESCE(NEW.grn_id, OLD.grn_id);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'GRN header % does not exist', COALESCE(NEW.grn_id, OLD.grn_id);
  END IF;

  IF v_grn.status <> 'draft' THEN
    RAISE EXCEPTION 'Cannot % lines on GRN % because status is % (only draft GRNs are editable)',
      TG_OP, v_grn.grn_number, v_grn.status;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  -- Verify item belongs to the same store
  SELECT store_id INTO v_item_store_id
  FROM public.stock
  WHERE id = NEW.item_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Stock item % does not exist', NEW.item_id;
  END IF;

  IF v_item_store_id IS DISTINCT FROM v_grn.store_id THEN
    RAISE EXCEPTION 'Item % belongs to store %, which does not match GRN store %',
      NEW.item_id, v_item_store_id, v_grn.store_id;
  END IF;

  -- Validate IMEI array if provided
  IF NEW.imei_list IS NOT NULL THEN
    IF cardinality(NEW.imei_list) > NEW.qty_received THEN
      RAISE EXCEPTION 'IMEI count (%) cannot exceed qty_received (%)',
        cardinality(NEW.imei_list), NEW.qty_received;
    END IF;

    FOREACH v_imei IN ARRAY NEW.imei_list LOOP
      IF NULLIF(btrim(v_imei), '') IS NULL THEN
        RAISE EXCEPTION 'imei_list cannot contain NULL or blank IMEI entries';
      END IF;
    END LOOP;

    SELECT COUNT(DISTINCT btrim(x)) INTO v_distinct_count
    FROM unnest(NEW.imei_list) AS x;

    IF v_distinct_count <> cardinality(NEW.imei_list) THEN
      RAISE EXCEPTION 'imei_list contains duplicate IMEI values on the same GRN line';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_10_grn_line_guard ON public.grn_line;
CREATE TRIGGER trg_10_grn_line_guard
  BEFORE INSERT OR UPDATE OR DELETE ON public.grn_line
  FOR EACH ROW EXECUTE FUNCTION public.fn_grn_line_guard();

-- Guard grn_header creation, status transitions, and prevent deletion of posted/cancelled GRNs
CREATE OR REPLACE FUNCTION public.fn_grn_header_before_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_line_count integer;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'draft' THEN
      RAISE EXCEPTION 'New GRN must be created with status = ''draft'' before adding lines and posting';
    END IF;
    NEW.posted_at := NULL;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN
      RAISE EXCEPTION 'Cannot delete GRN % with status %. Cancel a posted GRN instead.',
        OLD.grn_number, OLD.status;
    END IF;
    RETURN OLD;
  END IF;

  -- TG_OP = 'UPDATE'
  IF OLD.status = 'cancelled' THEN
    RAISE EXCEPTION 'Cancelled GRN % cannot be modified', OLD.grn_number;
  END IF;

  IF OLD.status = 'posted' THEN
    IF NEW.status = 'draft' THEN
      RAISE EXCEPTION 'Posted GRN % cannot revert to draft', OLD.grn_number;
    END IF;
    IF NEW.store_id IS DISTINCT FROM OLD.store_id
       OR NEW.vendor_id IS DISTINCT FROM OLD.vendor_id
       OR NEW.grn_date IS DISTINCT FROM OLD.grn_date
       OR NEW.grn_number IS DISTINCT FROM OLD.grn_number
       OR NEW.posted_at IS DISTINCT FROM OLD.posted_at THEN
      RAISE EXCEPTION 'Header fields on posted GRN % are immutable', OLD.grn_number;
    END IF;
    RETURN NEW;
  END IF;

  -- OLD.status = 'draft'
  IF NEW.status = 'posted' THEN
    SELECT COUNT(*) INTO v_line_count
    FROM public.grn_line
    WHERE grn_id = NEW.id;

    IF v_line_count = 0 THEN
      RAISE EXCEPTION 'Cannot post GRN % with no lines', NEW.grn_number;
    END IF;

    NEW.posted_at := COALESCE(NEW.posted_at, now());
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_10_grn_header_before_guard ON public.grn_header;
CREATE TRIGGER trg_10_grn_header_before_guard
  BEFORE INSERT OR UPDATE OR DELETE ON public.grn_header
  FOR EACH ROW EXECUTE FUNCTION public.fn_grn_header_before_guard();

-- Stock movement & stock_lots integration when GRN transitions draft -> posted or posted -> cancelled
-- Uses existing functions: public.next_lot_no(), public.adjust_lot_qty(), public.reconcile_store_stock()
CREATE OR REPLACE FUNCTION public.fn_grn_header_stock_sync()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_line record;
  v_item record;
  v_vendor_name text;
  v_lot_id uuid;
  v_lot_no text;
  v_requested_lot text;
  v_mov record;
  v_lot_qty integer;
BEGIN
  -- Draft -> Posted: create stock_movement IN for qty_accepted only, update/insert stock_lots, reconcile stock
  IF OLD.status = 'draft' AND NEW.status = 'posted' THEN
    SELECT vendor_name INTO v_vendor_name
    FROM public.vendors
    WHERE id = NEW.vendor_id;

    v_vendor_name := COALESCE(v_vendor_name, '');

    FOR v_line IN
      SELECT *
      FROM public.grn_line
      WHERE grn_id = NEW.id
      ORDER BY id
    LOOP
      IF v_line.qty_accepted > 0 THEN
        SELECT id, code, name INTO v_item
        FROM public.stock
        WHERE id = v_line.item_id;

        v_requested_lot := NULLIF(btrim(v_line.lot_or_batch), '');
        v_lot_id := NULL;
        v_lot_no := NULL;

        IF v_requested_lot IS NOT NULL THEN
          -- Reuse existing lot only if same store, same item_code, and same unit_cost
          SELECT id, lot_no INTO v_lot_id, v_lot_no
          FROM public.stock_lots
          WHERE lot_no = v_requested_lot
            AND store_id = NEW.store_id
            AND item_code = v_item.code
            AND purchase_price = v_line.unit_cost
          ORDER BY created_at ASC
          LIMIT 1
          FOR UPDATE;

          IF v_lot_id IS NOT NULL THEN
            PERFORM public.adjust_lot_qty(v_lot_id, v_line.qty_accepted);
          ELSE
            -- Check whether lot_no already exists globally (supports global-unique stock_lots schemas)
            IF NOT EXISTS (SELECT 1 FROM public.stock_lots WHERE lot_no = v_requested_lot) THEN
              v_lot_no := v_requested_lot;
            ELSE
              v_lot_no := public.next_lot_no();
              WHILE EXISTS (SELECT 1 FROM public.stock_lots WHERE lot_no = v_lot_no) LOOP
                v_lot_no := public.next_lot_no();
              END LOOP;
            END IF;

            INSERT INTO public.stock_lots (
              lot_no, purchase_id, item_code, item_name, date, supplier, qty, purchase_price, store_id
            ) VALUES (
              v_lot_no, NULL, v_item.code, v_item.name,
              to_char(NEW.grn_date, 'YYYY-MM-DD'), v_vendor_name,
              v_line.qty_accepted, v_line.unit_cost, NEW.store_id
            )
            RETURNING id INTO v_lot_id;
          END IF;
        ELSE
          v_lot_no := public.next_lot_no();
          WHILE EXISTS (SELECT 1 FROM public.stock_lots WHERE lot_no = v_lot_no) LOOP
            v_lot_no := public.next_lot_no();
          END LOOP;

          INSERT INTO public.stock_lots (
            lot_no, purchase_id, item_code, item_name, date, supplier, qty, purchase_price, store_id
          ) VALUES (
            v_lot_no, NULL, v_item.code, v_item.name,
            to_char(NEW.grn_date, 'YYYY-MM-DD'), v_vendor_name,
            v_line.qty_accepted, v_line.unit_cost, NEW.store_id
          )
          RETURNING id INTO v_lot_id;
        END IF;

        INSERT INTO public.stock_movement (
          store_id, item_id, lot_id, lot_no,
          movement_type, source_type, source_id, source_line_id,
          qty, unit_cost, imei_list, movement_date, notes
        ) VALUES (
          NEW.store_id, v_line.item_id, v_lot_id, v_lot_no,
          'IN', 'GRN', NEW.id, v_line.id,
          v_line.qty_accepted, v_line.unit_cost, v_line.imei_list, NEW.grn_date,
          'GRN ' || NEW.grn_number ||
          CASE WHEN v_requested_lot IS NOT NULL AND v_requested_lot <> v_lot_no
               THEN ' (batch: ' || v_requested_lot || ')'
               ELSE '' END
        );
      END IF;
    END LOOP;

    PERFORM public.reconcile_store_stock(NEW.store_id);
  END IF;

  -- Posted -> Cancelled: create reversing OUT movements & decrement stock_lots (never delete rows)
  IF OLD.status = 'posted' AND NEW.status = 'cancelled' THEN
    FOR v_mov IN
      SELECT *
      FROM public.stock_movement
      WHERE source_type = 'GRN'
        AND source_id = NEW.id
        AND movement_type = 'IN'
      ORDER BY created_at, id
    LOOP
      IF v_mov.lot_id IS NOT NULL THEN
        SELECT qty INTO v_lot_qty
        FROM public.stock_lots
        WHERE id = v_mov.lot_id
        FOR UPDATE;

        IF NOT FOUND OR v_lot_qty < v_mov.qty THEN
          RAISE EXCEPTION 'Cannot cancel GRN %: lot % has only % qty remaining, need % to reverse',
            NEW.grn_number, v_mov.lot_no, COALESCE(v_lot_qty, 0), v_mov.qty;
        END IF;

        PERFORM public.adjust_lot_qty(v_mov.lot_id, -v_mov.qty);
      END IF;

      INSERT INTO public.stock_movement (
        store_id, item_id, lot_id, lot_no,
        movement_type, source_type, source_id, source_line_id, reverses_movement_id,
        qty, unit_cost, imei_list, movement_date, notes
      ) VALUES (
        v_mov.store_id, v_mov.item_id, v_mov.lot_id, v_mov.lot_no,
        'OUT', 'GRN_CANCEL', NEW.id, v_mov.source_line_id, v_mov.id,
        v_mov.qty, v_mov.unit_cost, v_mov.imei_list, CURRENT_DATE,
        'Reversal of GRN ' || NEW.grn_number
      );
    END LOOP;

    PERFORM public.reconcile_store_stock(NEW.store_id);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_10_grn_header_stock_sync ON public.grn_header;
CREATE TRIGGER trg_10_grn_header_stock_sync
  AFTER UPDATE OF status ON public.grn_header
  FOR EACH ROW EXECUTE FUNCTION public.fn_grn_header_stock_sync();

-- 1.6 RLS & Grants for Part 1
ALTER TABLE public.grn_header ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grn_line ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movement ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS grn_header_select ON public.grn_header;
DROP POLICY IF EXISTS grn_header_insert ON public.grn_header;
DROP POLICY IF EXISTS grn_header_update ON public.grn_header;
DROP POLICY IF EXISTS grn_header_delete ON public.grn_header;

CREATE POLICY grn_header_select ON public.grn_header
  FOR SELECT TO authenticated
  USING (store_id = public.user_store_id() OR public.user_store_id() IS NULL);
CREATE POLICY grn_header_insert ON public.grn_header
  FOR INSERT TO authenticated
  WITH CHECK (store_id = public.user_store_id() OR public.user_store_id() IS NULL);
CREATE POLICY grn_header_update ON public.grn_header
  FOR UPDATE TO authenticated
  USING (store_id = public.user_store_id() OR public.user_store_id() IS NULL);
CREATE POLICY grn_header_delete ON public.grn_header
  FOR DELETE TO authenticated
  USING ((store_id = public.user_store_id() OR public.user_store_id() IS NULL) AND status = 'draft');

DROP POLICY IF EXISTS grn_line_select ON public.grn_line;
DROP POLICY IF EXISTS grn_line_insert ON public.grn_line;
DROP POLICY IF EXISTS grn_line_update ON public.grn_line;
DROP POLICY IF EXISTS grn_line_delete ON public.grn_line;

CREATE POLICY grn_line_select ON public.grn_line
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.grn_header gh
    WHERE gh.id = grn_line.grn_id
      AND (gh.store_id = public.user_store_id() OR public.user_store_id() IS NULL)
  ));
CREATE POLICY grn_line_insert ON public.grn_line
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.grn_header gh
    WHERE gh.id = grn_line.grn_id
      AND (gh.store_id = public.user_store_id() OR public.user_store_id() IS NULL)
  ));
CREATE POLICY grn_line_update ON public.grn_line
  FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.grn_header gh
    WHERE gh.id = grn_line.grn_id
      AND (gh.store_id = public.user_store_id() OR public.user_store_id() IS NULL)
  ));
CREATE POLICY grn_line_delete ON public.grn_line
  FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.grn_header gh
    WHERE gh.id = grn_line.grn_id
      AND (gh.store_id = public.user_store_id() OR public.user_store_id() IS NULL)
  ));

DROP POLICY IF EXISTS stock_movement_select ON public.stock_movement;
CREATE POLICY stock_movement_select ON public.stock_movement
  FOR SELECT TO authenticated
  USING (store_id = public.user_store_id() OR public.user_store_id() IS NULL);

REVOKE ALL ON public.grn_header FROM anon;
REVOKE ALL ON public.grn_line FROM anon;
REVOKE ALL ON public.stock_movement FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.grn_header TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.grn_line TO authenticated;
GRANT SELECT ON public.stock_movement TO authenticated;
GRANT EXECUTE ON FUNCTION public.next_grn_number(uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.next_grn_number(uuid) FROM anon;


-- ============================================================================
-- PART 2: VAT PURCHASE BILL
-- ============================================================================

-- 2.1 Purchase Bill Header
CREATE TABLE IF NOT EXISTS public.purchase_bill (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id           uuid NOT NULL REFERENCES public.vendors(id) ON DELETE RESTRICT,
  vendor_bill_number  text NOT NULL,
  bill_date           date NOT NULL DEFAULT CURRENT_DATE,
  store_id            uuid NOT NULL REFERENCES public.stores(id) ON DELETE RESTRICT,
  taxable_amount      numeric NOT NULL DEFAULT 0,
  vat_rate            numeric NOT NULL DEFAULT 13,
  vat_amount          numeric NOT NULL DEFAULT 0,
  total_amount        numeric NOT NULL DEFAULT 0,
  status              text NOT NULL DEFAULT 'draft',
  created_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_purchase_bill_vendor_bill_no UNIQUE (vendor_id, vendor_bill_number),
  CONSTRAINT chk_purchase_bill_status CHECK (status IN ('draft', 'posted', 'cancelled')),
  CONSTRAINT chk_purchase_bill_taxable_nonneg CHECK (taxable_amount >= 0),
  CONSTRAINT chk_purchase_bill_vat_rate CHECK (vat_rate >= 0 AND vat_rate <= 100),
  CONSTRAINT chk_purchase_bill_vat_nonneg CHECK (vat_amount >= 0),
  CONSTRAINT chk_purchase_bill_total_nonneg CHECK (total_amount >= 0),
  CONSTRAINT chk_purchase_bill_total_sum CHECK (ROUND(taxable_amount, 2) + ROUND(vat_amount, 2) = ROUND(total_amount, 2))
);

CREATE INDEX IF NOT EXISTS idx_purchase_bill_store_date ON public.purchase_bill(store_id, bill_date);
CREATE INDEX IF NOT EXISTS idx_purchase_bill_vendor ON public.purchase_bill(vendor_id);
CREATE INDEX IF NOT EXISTS idx_purchase_bill_status ON public.purchase_bill(status);
CREATE INDEX IF NOT EXISTS idx_purchase_bill_norm_no ON public.purchase_bill(UPPER(BTRIM(vendor_bill_number)));

-- 2.2 Purchase Bill <-> GRN Line Link Table
CREATE TABLE IF NOT EXISTS public.purchase_bill_grn (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_bill_id  uuid NOT NULL REFERENCES public.purchase_bill(id) ON DELETE CASCADE,
  grn_line_id       uuid NOT NULL REFERENCES public.grn_line(id) ON DELETE RESTRICT,
  billed_qty        integer NOT NULL,
  billed_amount     numeric NOT NULL DEFAULT 0,
  override_reason   text NULL,
  CONSTRAINT uq_purchase_bill_grn_line UNIQUE (purchase_bill_id, grn_line_id),
  CONSTRAINT chk_purchase_bill_grn_qty_pos CHECK (billed_qty > 0),
  CONSTRAINT chk_purchase_bill_grn_amount_nonneg CHECK (billed_amount >= 0)
);

CREATE INDEX IF NOT EXISTS idx_purchase_bill_grn_bill ON public.purchase_bill_grn(purchase_bill_id);
CREATE INDEX IF NOT EXISTS idx_purchase_bill_grn_line ON public.purchase_bill_grn(grn_line_id);

-- 2.3 Over-billing & consistency trigger on purchase_bill_grn
CREATE OR REPLACE FUNCTION public.fn_purchase_bill_grn_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_bill public.purchase_bill%ROWTYPE;
  v_grn_line public.grn_line%ROWTYPE;
  v_grn_header public.grn_header%ROWTYPE;
  v_other_billed_qty integer;
  v_total_billed_qty integer;
BEGIN
  SELECT * INTO v_bill
  FROM public.purchase_bill
  WHERE id = COALESCE(NEW.purchase_bill_id, OLD.purchase_bill_id);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'purchase_bill % does not exist', COALESCE(NEW.purchase_bill_id, OLD.purchase_bill_id);
  END IF;

  IF v_bill.status <> 'draft' THEN
    RAISE EXCEPTION 'Cannot % purchase_bill_grn for bill % because status is % (only draft bills are editable)',
      TG_OP, v_bill.vendor_bill_number, v_bill.status;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  -- Lock GRN line row to serialize concurrent billing checks
  SELECT * INTO v_grn_line
  FROM public.grn_line
  WHERE id = NEW.grn_line_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'grn_line % does not exist', NEW.grn_line_id;
  END IF;

  SELECT * INTO v_grn_header
  FROM public.grn_header
  WHERE id = v_grn_line.grn_id;

  IF v_grn_header.status <> 'posted' THEN
    RAISE EXCEPTION 'Cannot bill GRN % line % because GRN status is % (must be posted)',
      v_grn_header.grn_number, NEW.grn_line_id, v_grn_header.status;
  END IF;

  IF v_grn_header.vendor_id IS DISTINCT FROM v_bill.vendor_id THEN
    RAISE EXCEPTION 'Vendor mismatch: GRN % belongs to vendor %, bill belongs to vendor %',
      v_grn_header.grn_number, v_grn_header.vendor_id, v_bill.vendor_id;
  END IF;

  IF v_grn_header.store_id IS DISTINCT FROM v_bill.store_id THEN
    RAISE EXCEPTION 'Store mismatch: GRN % belongs to store %, bill belongs to store %',
      v_grn_header.grn_number, v_grn_header.store_id, v_bill.store_id;
  END IF;

  -- Sum billed_qty across all non-cancelled bills for this GRN line
  SELECT COALESCE(SUM(pbg.billed_qty), 0)
  INTO v_other_billed_qty
  FROM public.purchase_bill_grn pbg
  JOIN public.purchase_bill pb ON pb.id = pbg.purchase_bill_id
  WHERE pbg.grn_line_id = NEW.grn_line_id
    AND pbg.id <> NEW.id
    AND pb.status <> 'cancelled';

  v_total_billed_qty := v_other_billed_qty + NEW.billed_qty;

  IF v_total_billed_qty > v_grn_line.qty_accepted
     AND NULLIF(btrim(NEW.override_reason), '') IS NULL THEN
    RAISE EXCEPTION 'Over-billing rejected for GRN % line %: total billed qty (%) exceeds accepted qty (%) without an override_reason',
      v_grn_header.grn_number, NEW.grn_line_id, v_total_billed_qty, v_grn_line.qty_accepted;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_10_purchase_bill_grn_guard ON public.purchase_bill_grn;
CREATE TRIGGER trg_10_purchase_bill_grn_guard
  BEFORE INSERT OR UPDATE OR DELETE ON public.purchase_bill_grn
  FOR EACH ROW EXECUTE FUNCTION public.fn_purchase_bill_grn_guard();

-- 2.4 Guard purchase_bill lifecycle and prevent deleting posted/cancelled bills
CREATE OR REPLACE FUNCTION public.fn_purchase_bill_before_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_link_count integer;
  v_bad_line record;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'draft' THEN
      RAISE EXCEPTION 'New purchase_bill must be created with status = ''draft'' before linking GRN lines and posting';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN
      RAISE EXCEPTION 'Cannot delete purchase_bill % with status %. Cancel a posted bill instead.',
        OLD.vendor_bill_number, OLD.status;
    END IF;
    RETURN OLD;
  END IF;

  -- TG_OP = 'UPDATE'
  IF OLD.status = 'cancelled' THEN
    RAISE EXCEPTION 'Cancelled purchase_bill % cannot be modified', OLD.vendor_bill_number;
  END IF;

  IF OLD.status = 'posted' THEN
    IF NEW.status = 'draft' THEN
      RAISE EXCEPTION 'Posted purchase_bill % cannot revert to draft', OLD.vendor_bill_number;
    END IF;
    IF NEW.vendor_id IS DISTINCT FROM OLD.vendor_id
       OR NEW.vendor_bill_number IS DISTINCT FROM OLD.vendor_bill_number
       OR NEW.bill_date IS DISTINCT FROM OLD.bill_date
       OR NEW.store_id IS DISTINCT FROM OLD.store_id
       OR NEW.taxable_amount IS DISTINCT FROM OLD.taxable_amount
       OR NEW.vat_rate IS DISTINCT FROM OLD.vat_rate
       OR NEW.vat_amount IS DISTINCT FROM OLD.vat_amount
       OR NEW.total_amount IS DISTINCT FROM OLD.total_amount THEN
      RAISE EXCEPTION 'Amounts and header fields on posted purchase_bill % are immutable',
        OLD.vendor_bill_number;
    END IF;
    RETURN NEW;
  END IF;

  -- OLD.status = 'draft' -> 'posted'
  IF NEW.status = 'posted' THEN
    SELECT COUNT(*) INTO v_link_count
    FROM public.purchase_bill_grn
    WHERE purchase_bill_id = NEW.id;

    IF v_link_count = 0 THEN
      RAISE EXCEPTION 'Cannot post purchase_bill % with no linked GRN lines in purchase_bill_grn',
        NEW.vendor_bill_number;
    END IF;

    -- Re-verify every linked GRN is posted and over-billing rule holds at posting time
    FOR v_bad_line IN
      SELECT
        pbg.grn_line_id,
        gh.grn_number,
        gh.status AS grn_status,
        gl.qty_accepted,
        pbg.override_reason,
        (
          SELECT COALESCE(SUM(p2.billed_qty), 0)
          FROM public.purchase_bill_grn p2
          JOIN public.purchase_bill b2 ON b2.id = p2.purchase_bill_id
          WHERE p2.grn_line_id = pbg.grn_line_id
            AND b2.status <> 'cancelled'
        ) AS total_billed_qty
      FROM public.purchase_bill_grn pbg
      JOIN public.grn_line gl ON gl.id = pbg.grn_line_id
      JOIN public.grn_header gh ON gh.id = gl.grn_id
      WHERE pbg.purchase_bill_id = NEW.id
    LOOP
      IF v_bad_line.grn_status <> 'posted' THEN
        RAISE EXCEPTION 'Cannot post purchase_bill %: linked GRN % has status %',
          NEW.vendor_bill_number, v_bad_line.grn_number, v_bad_line.grn_status;
      END IF;

      IF v_bad_line.total_billed_qty > v_bad_line.qty_accepted
         AND NULLIF(btrim(v_bad_line.override_reason), '') IS NULL THEN
        RAISE EXCEPTION 'Over-billing rejected on bill % for GRN % line %: billed (%) > accepted (%) without override_reason',
          NEW.vendor_bill_number, v_bad_line.grn_number, v_bad_line.grn_line_id,
          v_bad_line.total_billed_qty, v_bad_line.qty_accepted;
      END IF;
    END LOOP;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_10_purchase_bill_before_guard ON public.purchase_bill;
CREATE TRIGGER trg_10_purchase_bill_before_guard
  BEFORE INSERT OR UPDATE OR DELETE ON public.purchase_bill
  FOR EACH ROW EXECUTE FUNCTION public.fn_purchase_bill_before_guard();

-- 2.5 Prevent cancelling a posted GRN if any of its lines are linked to an active (draft/posted) purchase bill
CREATE OR REPLACE FUNCTION public.fn_grn_prevent_cancel_if_billed()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_bill_no text;
BEGIN
  IF OLD.status = 'posted' AND NEW.status = 'cancelled' THEN
    SELECT pb.vendor_bill_number INTO v_bill_no
    FROM public.purchase_bill_grn pbg
    JOIN public.grn_line gl ON gl.id = pbg.grn_line_id
    JOIN public.purchase_bill pb ON pb.id = pbg.purchase_bill_id
    WHERE gl.grn_id = NEW.id
      AND pb.status <> 'cancelled'
    LIMIT 1;

    IF v_bill_no IS NOT NULL THEN
      RAISE EXCEPTION 'Cannot cancel GRN %: referenced by active purchase bill % (cancel the bill first)',
        NEW.grn_number, v_bill_no;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_20_grn_prevent_cancel_if_billed ON public.grn_header;
CREATE TRIGGER trg_20_grn_prevent_cancel_if_billed
  BEFORE UPDATE OF status ON public.grn_header
  FOR EACH ROW EXECUTE FUNCTION public.fn_grn_prevent_cancel_if_billed();

-- 2.6 View: unbilled_grn_lines
-- Accepted GRN lines on posted GRNs with remaining unbilled quantity and amount
CREATE OR REPLACE VIEW public.unbilled_grn_lines
WITH (security_invoker = true) AS
SELECT
  gl.id                                                               AS grn_line_id,
  gh.id                                                               AS grn_id,
  gh.grn_number,
  gh.grn_date,
  gh.store_id,
  gh.vendor_id,
  gl.item_id,
  st.code                                                             AS item_code,
  st.name                                                             AS item_name,
  gl.lot_or_batch,
  gl.qty_accepted,
  COALESCE(SUM(pbg.billed_qty) FILTER (WHERE pb.status = 'posted'), 0)::integer
                                                                      AS billed_qty,
  COALESCE(SUM(pbg.billed_qty) FILTER (WHERE pb.status = 'draft'), 0)::integer
                                                                      AS draft_billed_qty,
  GREATEST(
    0,
    gl.qty_accepted - COALESCE(SUM(pbg.billed_qty) FILTER (WHERE pb.status = 'posted'), 0)
  )::integer                                                          AS unbilled_qty,
  gl.unit_cost,
  ROUND(gl.qty_accepted * gl.unit_cost, 2)                            AS accepted_amount,
  ROUND(COALESCE(SUM(pbg.billed_amount) FILTER (WHERE pb.status = 'posted'), 0), 2)
                                                                      AS billed_amount,
  ROUND(
    GREATEST(
      0,
      gl.qty_accepted - COALESCE(SUM(pbg.billed_qty) FILTER (WHERE pb.status = 'posted'), 0)
    ) * gl.unit_cost,
    2
  )                                                                   AS unbilled_amount
FROM public.grn_line gl
JOIN public.grn_header gh ON gh.id = gl.grn_id
JOIN public.stock st ON st.id = gl.item_id
LEFT JOIN public.purchase_bill_grn pbg ON pbg.grn_line_id = gl.id
LEFT JOIN public.purchase_bill pb ON pb.id = pbg.purchase_bill_id
WHERE gh.status = 'posted'
  AND gl.qty_accepted > 0
GROUP BY
  gl.id, gh.id, gh.grn_number, gh.grn_date, gh.store_id, gh.vendor_id,
  gl.item_id, st.code, st.name, gl.lot_or_batch, gl.qty_accepted, gl.unit_cost
HAVING
  gl.qty_accepted - COALESCE(SUM(pbg.billed_qty) FILTER (WHERE pb.status = 'posted'), 0) > 0;

-- 2.7 RLS & Grants for Part 2
ALTER TABLE public.purchase_bill ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_bill_grn ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS purchase_bill_select ON public.purchase_bill;
DROP POLICY IF EXISTS purchase_bill_insert ON public.purchase_bill;
DROP POLICY IF EXISTS purchase_bill_update ON public.purchase_bill;
DROP POLICY IF EXISTS purchase_bill_delete ON public.purchase_bill;

CREATE POLICY purchase_bill_select ON public.purchase_bill
  FOR SELECT TO authenticated
  USING (store_id = public.user_store_id() OR public.user_store_id() IS NULL);
CREATE POLICY purchase_bill_insert ON public.purchase_bill
  FOR INSERT TO authenticated
  WITH CHECK (store_id = public.user_store_id() OR public.user_store_id() IS NULL);
CREATE POLICY purchase_bill_update ON public.purchase_bill
  FOR UPDATE TO authenticated
  USING (store_id = public.user_store_id() OR public.user_store_id() IS NULL);
CREATE POLICY purchase_bill_delete ON public.purchase_bill
  FOR DELETE TO authenticated
  USING ((store_id = public.user_store_id() OR public.user_store_id() IS NULL) AND status = 'draft');

DROP POLICY IF EXISTS purchase_bill_grn_select ON public.purchase_bill_grn;
DROP POLICY IF EXISTS purchase_bill_grn_insert ON public.purchase_bill_grn;
DROP POLICY IF EXISTS purchase_bill_grn_update ON public.purchase_bill_grn;
DROP POLICY IF EXISTS purchase_bill_grn_delete ON public.purchase_bill_grn;

CREATE POLICY purchase_bill_grn_select ON public.purchase_bill_grn
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.purchase_bill pb
    WHERE pb.id = purchase_bill_grn.purchase_bill_id
      AND (pb.store_id = public.user_store_id() OR public.user_store_id() IS NULL)
  ));
CREATE POLICY purchase_bill_grn_insert ON public.purchase_bill_grn
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.purchase_bill pb
    WHERE pb.id = purchase_bill_grn.purchase_bill_id
      AND (pb.store_id = public.user_store_id() OR public.user_store_id() IS NULL)
  ));
CREATE POLICY purchase_bill_grn_update ON public.purchase_bill_grn
  FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.purchase_bill pb
    WHERE pb.id = purchase_bill_grn.purchase_bill_id
      AND (pb.store_id = public.user_store_id() OR public.user_store_id() IS NULL)
  ));
CREATE POLICY purchase_bill_grn_delete ON public.purchase_bill_grn
  FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.purchase_bill pb
    WHERE pb.id = purchase_bill_grn.purchase_bill_id
      AND (pb.store_id = public.user_store_id() OR public.user_store_id() IS NULL)
  ));

REVOKE ALL ON public.purchase_bill FROM anon;
REVOKE ALL ON public.purchase_bill_grn FROM anon;
REVOKE ALL ON public.unbilled_grn_lines FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.purchase_bill TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.purchase_bill_grn TO authenticated;
GRANT SELECT ON public.unbilled_grn_lines TO authenticated;


-- ============================================================================
-- PART 3: ACCOUNTING ENTRIES
-- ============================================================================

-- 3.1 Chart of Accounts (new table, seeded with the 5 required accounts)
CREATE TABLE IF NOT EXISTS public.chart_of_accounts (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_code    text NOT NULL UNIQUE,
  account_name    text NOT NULL UNIQUE,
  account_type    text NOT NULL,
  normal_balance  text NOT NULL,
  is_active       boolean NOT NULL DEFAULT true,
  description     text NOT NULL DEFAULT '',
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_coa_account_type CHECK (account_type IN ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE')),
  CONSTRAINT chk_coa_normal_balance CHECK (normal_balance IN ('DEBIT', 'CREDIT'))
);

INSERT INTO public.chart_of_accounts (account_code, account_name, account_type, normal_balance, description) VALUES
  ('1300', 'Inventory', 'ASSET', 'DEBIT', 'Merchandise inventory valued at accepted GRN cost'),
  ('1410', 'VAT Input Recoverable', 'ASSET', 'DEBIT', 'Recoverable input VAT on vendor purchase bills, separate from VAT output'),
  ('2110', 'GRN Received Not Invoiced', 'LIABILITY', 'CREDIT', 'Clearing liability for goods received on GRN awaiting vendor purchase bill'),
  ('2100', 'Vendor Payable', 'LIABILITY', 'CREDIT', 'Accounts payable to vendors for posted VAT purchase bills'),
  ('5200', 'Purchase Price Variance', 'EXPENSE', 'DEBIT', 'Difference between vendor bill taxable amount and GRN accepted value')
ON CONFLICT (account_name) DO NOTHING;

-- 3.2 Journal Entry Header & Lines
CREATE SEQUENCE IF NOT EXISTS public.journal_entry_no_seq START 1;

CREATE OR REPLACE FUNCTION public.next_journal_entry_no()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT 'JE-' || LPAD(nextval('public.journal_entry_no_seq')::text, 6, '0');
$$;

CREATE TABLE IF NOT EXISTS public.journal_entry (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_number        text NOT NULL UNIQUE DEFAULT public.next_journal_entry_no(),
  entry_date          date NOT NULL DEFAULT CURRENT_DATE,
  store_id            uuid NOT NULL REFERENCES public.stores(id) ON DELETE RESTRICT,
  source_type         text NOT NULL,
  grn_id              uuid NULL REFERENCES public.grn_header(id) ON DELETE RESTRICT,
  purchase_bill_id    uuid NULL REFERENCES public.purchase_bill(id) ON DELETE RESTRICT,
  reverses_journal_id uuid NULL REFERENCES public.journal_entry(id) ON DELETE RESTRICT,
  description         text NOT NULL DEFAULT '',
  status              text NOT NULL DEFAULT 'posted',
  created_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_journal_source_type CHECK (source_type IN ('GRN', 'GRN_CANCEL', 'PURCHASE_BILL', 'PURCHASE_BILL_CANCEL')),
  CONSTRAINT chk_journal_status CHECK (status IN ('posted')),
  CONSTRAINT chk_journal_source_doc CHECK (
    (grn_id IS NOT NULL AND purchase_bill_id IS NULL)
    OR (grn_id IS NULL AND purchase_bill_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_journal_entry_store_date ON public.journal_entry(store_id, entry_date);
CREATE INDEX IF NOT EXISTS idx_journal_entry_grn ON public.journal_entry(grn_id) WHERE grn_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_journal_entry_bill ON public.journal_entry(purchase_bill_id) WHERE purchase_bill_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.journal_line (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_entry_id  uuid NOT NULL REFERENCES public.journal_entry(id) ON DELETE RESTRICT,
  line_no           integer NOT NULL,
  account_id        uuid NOT NULL REFERENCES public.chart_of_accounts(id) ON DELETE RESTRICT,
  debit             numeric(14,2) NOT NULL DEFAULT 0,
  credit            numeric(14,2) NOT NULL DEFAULT 0,
  description       text NOT NULL DEFAULT '',
  created_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_journal_line_no UNIQUE (journal_entry_id, line_no),
  CONSTRAINT chk_journal_line_debit_nonneg CHECK (debit >= 0),
  CONSTRAINT chk_journal_line_credit_nonneg CHECK (credit >= 0),
  CONSTRAINT chk_journal_line_one_side CHECK ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0))
);

CREATE INDEX IF NOT EXISTS idx_journal_line_entry ON public.journal_line(journal_entry_id);
CREATE INDEX IF NOT EXISTS idx_journal_line_account ON public.journal_line(account_id);

-- 3.3 Balance validation & immutability triggers
CREATE OR REPLACE FUNCTION public.assert_journal_entry_balanced(p_journal_entry_id uuid)
RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_total_debit  numeric(14,2);
  v_total_credit numeric(14,2);
  v_line_count   integer;
BEGIN
  SELECT
    COUNT(*),
    COALESCE(SUM(debit), 0)::numeric(14,2),
    COALESCE(SUM(credit), 0)::numeric(14,2)
  INTO v_line_count, v_total_debit, v_total_credit
  FROM public.journal_line
  WHERE journal_entry_id = p_journal_entry_id;

  IF v_line_count < 2 THEN
    RAISE EXCEPTION 'Journal entry % rejected: must have at least 2 lines (found %)',
      p_journal_entry_id, v_line_count;
  END IF;

  IF v_total_debit <= 0 OR v_total_debit <> v_total_credit THEN
    RAISE EXCEPTION 'Unbalanced journal entry % rejected: debits (%) <> credits (%)',
      p_journal_entry_id, v_total_debit, v_total_credit;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_trg_check_journal_balance()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_je_id uuid;
BEGIN
  IF TG_TABLE_NAME = 'journal_entry' THEN
    v_je_id := NEW.id;
  ELSE
    v_je_id := COALESCE(NEW.journal_entry_id, OLD.journal_entry_id);
  END IF;

  IF EXISTS (SELECT 1 FROM public.journal_entry WHERE id = v_je_id) THEN
    PERFORM public.assert_journal_entry_balanced(v_je_id);
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_journal_entry_balance_check ON public.journal_entry;
CREATE CONSTRAINT TRIGGER trg_journal_entry_balance_check
  AFTER INSERT OR UPDATE ON public.journal_entry
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.fn_trg_check_journal_balance();

DROP TRIGGER IF EXISTS trg_journal_line_balance_check ON public.journal_line;
CREATE CONSTRAINT TRIGGER trg_journal_line_balance_check
  AFTER INSERT OR UPDATE OR DELETE ON public.journal_line
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.fn_trg_check_journal_balance();

-- Prevent deleting or updating posted journal entries/lines ("never deletes the original")
CREATE OR REPLACE FUNCTION public.fn_journal_immutable()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION '% is immutable; % is not allowed. Post a reversing journal entry instead.',
    TG_TABLE_NAME, TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS trg_10_journal_entry_immutable ON public.journal_entry;
CREATE TRIGGER trg_10_journal_entry_immutable
  BEFORE UPDATE OR DELETE ON public.journal_entry
  FOR EACH ROW EXECUTE FUNCTION public.fn_journal_immutable();

DROP TRIGGER IF EXISTS trg_10_journal_line_immutable ON public.journal_line;
CREATE TRIGGER trg_10_journal_line_immutable
  BEFORE UPDATE OR DELETE ON public.journal_line
  FOR EACH ROW EXECUTE FUNCTION public.fn_journal_immutable();

-- Helper: Look up account id by exact account_name
CREATE OR REPLACE FUNCTION public.get_account_id(p_account_name text)
RETURNS uuid
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  SELECT id INTO v_id
  FROM public.chart_of_accounts
  WHERE account_name = p_account_name
    AND is_active = true;

  IF v_id IS NULL THEN
    RAISE EXCEPTION 'Required active account "%" not found in chart_of_accounts', p_account_name;
  END IF;

  RETURN v_id;
END;
$$;

-- Helper: Post a reversing journal entry by swapping debits and credits
CREATE OR REPLACE FUNCTION public.post_reversing_journal_entry(
  p_original_journal_id uuid,
  p_source_type text,
  p_reversal_date date,
  p_description text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_orig public.journal_entry%ROWTYPE;
  v_rev_id uuid;
BEGIN
  SELECT * INTO v_orig
  FROM public.journal_entry
  WHERE id = p_original_journal_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Original journal entry % not found for reversal', p_original_journal_id;
  END IF;

  INSERT INTO public.journal_entry (
    entry_date, store_id, source_type, grn_id, purchase_bill_id,
    reverses_journal_id, description, status
  ) VALUES (
    p_reversal_date, v_orig.store_id, p_source_type, v_orig.grn_id, v_orig.purchase_bill_id,
    v_orig.id, p_description, 'posted'
  )
  RETURNING id INTO v_rev_id;

  INSERT INTO public.journal_line (
    journal_entry_id, line_no, account_id, debit, credit, description
  )
  SELECT
    v_rev_id,
    jl.line_no,
    jl.account_id,
    jl.credit,
    jl.debit,
    'Reversal: ' || jl.description
  FROM public.journal_line jl
  WHERE jl.journal_entry_id = v_orig.id
  ORDER BY jl.line_no;

  PERFORM public.assert_journal_entry_balanced(v_rev_id);

  RETURN v_rev_id;
END;
$$;

-- 3.4 Accounting trigger for GRN posting and GRN cancellation
CREATE OR REPLACE FUNCTION public.fn_grn_header_accounting()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_accepted_value numeric(14,2);
  v_inv_acct_id uuid;
  v_grni_acct_id uuid;
  v_je_id uuid;
  v_orig_je_id uuid;
BEGIN
  -- Draft -> Posted: Dr Inventory, Cr GRN Received Not Invoiced at accepted value
  IF OLD.status = 'draft' AND NEW.status = 'posted' THEN
    SELECT ROUND(COALESCE(SUM(qty_accepted * unit_cost), 0), 2)::numeric(14,2)
    INTO v_accepted_value
    FROM public.grn_line
    WHERE grn_id = NEW.id;

    IF v_accepted_value > 0 THEN
      v_inv_acct_id := public.get_account_id('Inventory');
      v_grni_acct_id := public.get_account_id('GRN Received Not Invoiced');

      INSERT INTO public.journal_entry (
        entry_date, store_id, source_type, grn_id, purchase_bill_id, description, status
      ) VALUES (
        NEW.grn_date, NEW.store_id, 'GRN', NEW.id, NULL,
        'GRN Posting: ' || NEW.grn_number, 'posted'
      )
      RETURNING id INTO v_je_id;

      INSERT INTO public.journal_line (journal_entry_id, line_no, account_id, debit, credit, description) VALUES
        (v_je_id, 1, v_inv_acct_id,  v_accepted_value, 0, 'Inventory received on GRN ' || NEW.grn_number),
        (v_je_id, 2, v_grni_acct_id, 0, v_accepted_value, 'GRN Received Not Invoiced for ' || NEW.grn_number);

      PERFORM public.assert_journal_entry_balanced(v_je_id);
    END IF;
  END IF;

  -- Posted -> Cancelled: post reversing journal entry, never delete original
  IF OLD.status = 'posted' AND NEW.status = 'cancelled' THEN
    SELECT id INTO v_orig_je_id
    FROM public.journal_entry
    WHERE grn_id = NEW.id
      AND source_type = 'GRN'
    ORDER BY created_at ASC
    LIMIT 1;

    IF v_orig_je_id IS NOT NULL THEN
      PERFORM public.post_reversing_journal_entry(
        v_orig_je_id,
        'GRN_CANCEL',
        CURRENT_DATE,
        'Reversal of GRN ' || NEW.grn_number
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_20_grn_header_accounting ON public.grn_header;
CREATE TRIGGER trg_20_grn_header_accounting
  AFTER UPDATE OF status ON public.grn_header
  FOR EACH ROW EXECUTE FUNCTION public.fn_grn_header_accounting();

-- 3.5 Accounting trigger for Purchase Bill posting and cancellation
-- Note: Posting a purchase_bill never touches stock, stock_lots, or stock_movement.
CREATE OR REPLACE FUNCTION public.fn_purchase_bill_accounting()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_grn_value     numeric(14,2);
  v_taxable       numeric(14,2);
  v_vat           numeric(14,2);
  v_total         numeric(14,2);
  v_ppv           numeric(14,2);
  v_grni_acct_id  uuid;
  v_vat_acct_id   uuid;
  v_ppv_acct_id   uuid;
  v_ap_acct_id    uuid;
  v_je_id         uuid;
  v_orig_je_id    uuid;
  v_line_no       integer := 0;
BEGIN
  -- Draft -> Posted:
  --   Dr GRN Received Not Invoiced (GRN value of billed lines)
  --   Dr VAT Input Recoverable (vat_amount)
  --   Dr or Cr Purchase Price Variance (bill taxable amount minus GRN value)
  --   Cr Vendor Payable (total_amount)
  IF OLD.status = 'draft' AND NEW.status = 'posted' THEN
    SELECT ROUND(COALESCE(SUM(pbg.billed_qty * gl.unit_cost), 0), 2)::numeric(14,2)
    INTO v_grn_value
    FROM public.purchase_bill_grn pbg
    JOIN public.grn_line gl ON gl.id = pbg.grn_line_id
    WHERE pbg.purchase_bill_id = NEW.id;

    v_taxable := ROUND(NEW.taxable_amount, 2)::numeric(14,2);
    v_vat     := ROUND(NEW.vat_amount, 2)::numeric(14,2);
    v_total   := ROUND(NEW.total_amount, 2)::numeric(14,2);
    v_ppv     := (v_taxable - v_grn_value)::numeric(14,2);

    IF v_total <= 0 AND v_grn_value <= 0 THEN
      RAISE EXCEPTION 'Cannot post zero-value purchase bill %', NEW.vendor_bill_number;
    END IF;

    v_grni_acct_id := public.get_account_id('GRN Received Not Invoiced');
    v_vat_acct_id  := public.get_account_id('VAT Input Recoverable');
    v_ppv_acct_id  := public.get_account_id('Purchase Price Variance');
    v_ap_acct_id   := public.get_account_id('Vendor Payable');

    INSERT INTO public.journal_entry (
      entry_date, store_id, source_type, grn_id, purchase_bill_id, description, status
    ) VALUES (
      NEW.bill_date, NEW.store_id, 'PURCHASE_BILL', NULL, NEW.id,
      'Purchase Bill Posting: ' || NEW.vendor_bill_number, 'posted'
    )
    RETURNING id INTO v_je_id;

    IF v_grn_value > 0 THEN
      v_line_no := v_line_no + 1;
      INSERT INTO public.journal_line (journal_entry_id, line_no, account_id, debit, credit, description)
      VALUES (v_je_id, v_line_no, v_grni_acct_id, v_grn_value, 0,
              'Clear GRN Received Not Invoiced for bill ' || NEW.vendor_bill_number);
    END IF;

    IF v_vat > 0 THEN
      v_line_no := v_line_no + 1;
      INSERT INTO public.journal_line (journal_entry_id, line_no, account_id, debit, credit, description)
      VALUES (v_je_id, v_line_no, v_vat_acct_id, v_vat, 0,
              'Recoverable input VAT on bill ' || NEW.vendor_bill_number);
    END IF;

    IF v_ppv > 0 THEN
      v_line_no := v_line_no + 1;
      INSERT INTO public.journal_line (journal_entry_id, line_no, account_id, debit, credit, description)
      VALUES (v_je_id, v_line_no, v_ppv_acct_id, v_ppv, 0,
              'Unfavorable purchase price variance on bill ' || NEW.vendor_bill_number);
    ELSIF v_ppv < 0 THEN
      v_line_no := v_line_no + 1;
      INSERT INTO public.journal_line (journal_entry_id, line_no, account_id, debit, credit, description)
      VALUES (v_je_id, v_line_no, v_ppv_acct_id, 0, ABS(v_ppv),
              'Favorable purchase price variance on bill ' || NEW.vendor_bill_number);
    END IF;

    IF v_total > 0 THEN
      v_line_no := v_line_no + 1;
      INSERT INTO public.journal_line (journal_entry_id, line_no, account_id, debit, credit, description)
      VALUES (v_je_id, v_line_no, v_ap_acct_id, 0, v_total,
              'Vendor Payable for bill ' || NEW.vendor_bill_number);
    END IF;

    PERFORM public.assert_journal_entry_balanced(v_je_id);
  END IF;

  -- Posted -> Cancelled: post reversing journal entry, never delete original
  IF OLD.status = 'posted' AND NEW.status = 'cancelled' THEN
    SELECT id INTO v_orig_je_id
    FROM public.journal_entry
    WHERE purchase_bill_id = NEW.id
      AND source_type = 'PURCHASE_BILL'
    ORDER BY created_at ASC
    LIMIT 1;

    IF v_orig_je_id IS NOT NULL THEN
      PERFORM public.post_reversing_journal_entry(
        v_orig_je_id,
        'PURCHASE_BILL_CANCEL',
        CURRENT_DATE,
        'Reversal of Purchase Bill ' || NEW.vendor_bill_number
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_20_purchase_bill_accounting ON public.purchase_bill;
CREATE TRIGGER trg_20_purchase_bill_accounting
  AFTER UPDATE OF status ON public.purchase_bill
  FOR EACH ROW EXECUTE FUNCTION public.fn_purchase_bill_accounting();

-- 3.6 Convenience RPCs for posting & cancelling GRNs and Purchase Bills
CREATE OR REPLACE FUNCTION public.post_grn(p_grn_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status text;
BEGIN
  SELECT status INTO v_status FROM public.grn_header WHERE id = p_grn_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'GRN % not found', p_grn_id;
  END IF;
  IF v_status <> 'draft' THEN
    RAISE EXCEPTION 'GRN % cannot be posted because status is %', p_grn_id, v_status;
  END IF;

  UPDATE public.grn_header
  SET status = 'posted', posted_at = COALESCE(posted_at, now())
  WHERE id = p_grn_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_grn(p_grn_id uuid, p_reason text DEFAULT '')
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status text;
BEGIN
  SELECT status INTO v_status FROM public.grn_header WHERE id = p_grn_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'GRN % not found', p_grn_id;
  END IF;
  IF v_status = 'cancelled' THEN
    RAISE EXCEPTION 'GRN % is already cancelled', p_grn_id;
  END IF;

  UPDATE public.grn_header
  SET status = 'cancelled',
      notes = CASE
                WHEN NULLIF(btrim(p_reason), '') IS NOT NULL
                THEN TRIM(BOTH ' ' FROM COALESCE(notes, '') || CASE WHEN COALESCE(notes, '') = '' THEN '' ELSE ' | ' END || 'Cancelled: ' || p_reason)
                ELSE notes
              END
  WHERE id = p_grn_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.post_purchase_bill(p_bill_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status text;
BEGIN
  SELECT status INTO v_status FROM public.purchase_bill WHERE id = p_bill_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'purchase_bill % not found', p_bill_id;
  END IF;
  IF v_status <> 'draft' THEN
    RAISE EXCEPTION 'purchase_bill % cannot be posted because status is %', p_bill_id, v_status;
  END IF;

  UPDATE public.purchase_bill
  SET status = 'posted'
  WHERE id = p_bill_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_purchase_bill(p_bill_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status text;
BEGIN
  SELECT status INTO v_status FROM public.purchase_bill WHERE id = p_bill_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'purchase_bill % not found', p_bill_id;
  END IF;
  IF v_status = 'cancelled' THEN
    RAISE EXCEPTION 'purchase_bill % is already cancelled', p_bill_id;
  END IF;

  UPDATE public.purchase_bill
  SET status = 'cancelled'
  WHERE id = p_bill_id;
END;
$$;

-- 3.7 RLS & Grants for Part 3
ALTER TABLE public.chart_of_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journal_entry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journal_line ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS coa_select ON public.chart_of_accounts;
DROP POLICY IF EXISTS coa_insert ON public.chart_of_accounts;
CREATE POLICY coa_select ON public.chart_of_accounts
  FOR SELECT TO authenticated USING (true);
CREATE POLICY coa_insert ON public.chart_of_accounts
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS journal_entry_select ON public.journal_entry;
DROP POLICY IF EXISTS journal_entry_insert ON public.journal_entry;
CREATE POLICY journal_entry_select ON public.journal_entry
  FOR SELECT TO authenticated
  USING (store_id = public.user_store_id() OR public.user_store_id() IS NULL);
CREATE POLICY journal_entry_insert ON public.journal_entry
  FOR INSERT TO authenticated
  WITH CHECK (store_id = public.user_store_id() OR public.user_store_id() IS NULL);

DROP POLICY IF EXISTS journal_line_select ON public.journal_line;
DROP POLICY IF EXISTS journal_line_insert ON public.journal_line;
CREATE POLICY journal_line_select ON public.journal_line
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.journal_entry je
    WHERE je.id = journal_line.journal_entry_id
      AND (je.store_id = public.user_store_id() OR public.user_store_id() IS NULL)
  ));
CREATE POLICY journal_line_insert ON public.journal_line
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.journal_entry je
    WHERE je.id = journal_line.journal_entry_id
      AND (je.store_id = public.user_store_id() OR public.user_store_id() IS NULL)
  ));

REVOKE ALL ON public.chart_of_accounts FROM anon;
REVOKE ALL ON public.journal_entry FROM anon;
REVOKE ALL ON public.journal_line FROM anon;

GRANT SELECT, INSERT ON public.chart_of_accounts TO authenticated;
GRANT SELECT, INSERT ON public.journal_entry TO authenticated;
GRANT SELECT, INSERT ON public.journal_line TO authenticated;

GRANT EXECUTE ON FUNCTION public.next_journal_entry_no() TO authenticated;
GRANT EXECUTE ON FUNCTION public.post_grn(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_grn(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.post_purchase_bill(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_purchase_bill(uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.next_journal_entry_no() FROM anon;
REVOKE EXECUTE ON FUNCTION public.post_grn(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.cancel_grn(uuid, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.post_purchase_bill(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.cancel_purchase_bill(uuid) FROM anon;


-- ============================================================================
-- PART 4: READ-ONLY REPORTS
-- ============================================================================

-- 4.1 unbilled_grn_report: posted GRN lines not fully billed, aged by days since GRN date
CREATE OR REPLACE VIEW public.unbilled_grn_report
WITH (security_invoker = true) AS
SELECT
  ug.store_id,
  s.name                                   AS store_name,
  ug.vendor_id,
  v.vendor_code,
  v.vendor_name,
  ug.grn_id,
  ug.grn_number,
  ug.grn_date,
  ug.grn_line_id,
  ug.item_id,
  ug.item_code,
  ug.item_name,
  ug.lot_or_batch,
  ug.qty_accepted,
  ug.billed_qty,
  ug.unbilled_qty,
  ug.unit_cost,
  ug.unbilled_amount,
  (CURRENT_DATE - ug.grn_date)::integer    AS days_aged,
  CASE
    WHEN (CURRENT_DATE - ug.grn_date) <= 30 THEN '0-30 days'
    WHEN (CURRENT_DATE - ug.grn_date) <= 60 THEN '31-60 days'
    WHEN (CURRENT_DATE - ug.grn_date) <= 90 THEN '61-90 days'
    ELSE '90+ days'
  END                                      AS aging_bucket
FROM public.unbilled_grn_lines ug
JOIN public.stores s ON s.id = ug.store_id
JOIN public.vendors v ON v.id = ug.vendor_id
ORDER BY (CURRENT_DATE - ug.grn_date) DESC, ug.grn_date ASC, ug.grn_number ASC;

-- 4.2 vat_input_register: posted bills with vendor bill number, bill date, vendor name,
--     taxable amount, VAT amount, and GRN numbers covered
CREATE OR REPLACE VIEW public.vat_input_register
WITH (security_invoker = true) AS
SELECT
  pb.id                                                        AS purchase_bill_id,
  pb.store_id,
  s.name                                                       AS store_name,
  pb.vendor_bill_number,
  pb.bill_date,
  pb.vendor_id,
  v.vendor_code,
  v.vendor_name,
  v.vat_number                                                 AS vendor_vat_number,
  ROUND(pb.taxable_amount, 2)                                  AS taxable_amount,
  pb.vat_rate,
  ROUND(pb.vat_amount, 2)                                      AS vat_amount,
  ROUND(pb.total_amount, 2)                                    AS total_amount,
  COALESCE(
    ARRAY_AGG(DISTINCT gh.grn_number ORDER BY gh.grn_number)
      FILTER (WHERE gh.grn_number IS NOT NULL),
    ARRAY[]::text[]
  )                                                            AS grn_numbers,
  COALESCE(
    STRING_AGG(DISTINCT gh.grn_number, ', ' ORDER BY gh.grn_number),
    ''
  )                                                            AS grn_numbers_covered
FROM public.purchase_bill pb
JOIN public.stores s ON s.id = pb.store_id
JOIN public.vendors v ON v.id = pb.vendor_id
LEFT JOIN public.purchase_bill_grn pbg ON pbg.purchase_bill_id = pb.id
LEFT JOIN public.grn_line gl ON gl.id = pbg.grn_line_id
LEFT JOIN public.grn_header gh ON gh.id = gl.grn_id
WHERE pb.status = 'posted'
GROUP BY
  pb.id, pb.store_id, s.name, pb.vendor_bill_number, pb.bill_date,
  pb.vendor_id, v.vendor_code, v.vendor_name, v.vat_number,
  pb.taxable_amount, pb.vat_rate, pb.vat_amount, pb.total_amount;

-- Parameterized helper for date range + store filtering on vat_input_register
CREATE OR REPLACE FUNCTION public.get_vat_input_register(
  p_from_date date,
  p_to_date date,
  p_store_id uuid DEFAULT NULL
)
RETURNS TABLE (
  purchase_bill_id     uuid,
  store_id             uuid,
  store_name           text,
  vendor_bill_number   text,
  bill_date            date,
  vendor_id            uuid,
  vendor_code          text,
  vendor_name          text,
  vendor_vat_number    text,
  taxable_amount       numeric,
  vat_rate             numeric,
  vat_amount           numeric,
  total_amount         numeric,
  grn_numbers          text[],
  grn_numbers_covered  text
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT
    r.purchase_bill_id,
    r.store_id,
    r.store_name,
    r.vendor_bill_number,
    r.bill_date,
    r.vendor_id,
    r.vendor_code,
    r.vendor_name,
    r.vendor_vat_number,
    r.taxable_amount,
    r.vat_rate,
    r.vat_amount,
    r.total_amount,
    r.grn_numbers,
    r.grn_numbers_covered
  FROM public.vat_input_register r
  WHERE r.bill_date BETWEEN p_from_date AND p_to_date
    AND (p_store_id IS NULL OR r.store_id = p_store_id)
  ORDER BY r.bill_date ASC, r.vendor_bill_number ASC;
$$;

-- 4.3 stock_vs_ledger_check: total stock value from stock_lots vs Inventory account balance
--     Flags any difference; never auto-corrects.
CREATE OR REPLACE FUNCTION public.get_stock_vs_ledger_check(
  p_as_of_date date DEFAULT CURRENT_DATE,
  p_store_id uuid DEFAULT NULL
)
RETURNS TABLE (
  store_id                  uuid,
  store_name                text,
  as_of_date                date,
  stock_lots_value          numeric,
  inventory_ledger_balance  numeric,
  difference                numeric,
  status_flag               text
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH lot_totals AS (
    SELECT
      sl.store_id,
      ROUND(COALESCE(SUM(sl.qty * sl.purchase_price), 0), 2) AS lots_value
    FROM public.stock_lots sl
    WHERE (p_store_id IS NULL OR sl.store_id = p_store_id)
      AND (
        sl.date IS NULL
        OR sl.date = ''
        OR (sl.date ~ '^\d{4}-\d{2}-\d{2}$' AND sl.date::date <= p_as_of_date)
      )
    GROUP BY sl.store_id
  ),
  ledger_totals AS (
    SELECT
      je.store_id,
      ROUND(COALESCE(SUM(jl.debit - jl.credit), 0), 2) AS inv_balance
    FROM public.journal_line jl
    JOIN public.journal_entry je ON je.id = jl.journal_entry_id
    JOIN public.chart_of_accounts coa ON coa.id = jl.account_id
    WHERE coa.account_name = 'Inventory'
      AND je.status = 'posted'
      AND je.entry_date <= p_as_of_date
      AND (p_store_id IS NULL OR je.store_id = p_store_id)
    GROUP BY je.store_id
  )
  SELECT
    s.id                                                              AS store_id,
    s.name                                                            AS store_name,
    p_as_of_date                                                      AS as_of_date,
    COALESCE(lt.lots_value, 0.00)                                     AS stock_lots_value,
    COALESCE(glt.inv_balance, 0.00)                                   AS inventory_ledger_balance,
    (COALESCE(lt.lots_value, 0.00) - COALESCE(glt.inv_balance, 0.00)) AS difference,
    CASE
      WHEN COALESCE(lt.lots_value, 0.00) = COALESCE(glt.inv_balance, 0.00)
      THEN 'MATCH'
      ELSE 'MISMATCH_FLAGGED'
    END                                                               AS status_flag
  FROM public.stores s
  LEFT JOIN lot_totals lt ON lt.store_id = s.id
  LEFT JOIN ledger_totals glt ON glt.store_id = s.id
  WHERE (p_store_id IS NULL OR s.id = p_store_id)
    AND (s.id = public.user_store_id() OR public.user_store_id() IS NULL)
  ORDER BY s.name;
$$;

CREATE OR REPLACE VIEW public.stock_vs_ledger_check
WITH (security_invoker = true) AS
SELECT * FROM public.get_stock_vs_ledger_check(CURRENT_DATE, NULL);

-- 4.4 duplicate_bill_check: vendor bill numbers entered more than once across vendors or stores
CREATE OR REPLACE VIEW public.duplicate_bill_check
WITH (security_invoker = true) AS
SELECT
  UPPER(BTRIM(pb.vendor_bill_number))                             AS normalized_bill_number,
  COUNT(*)::integer                                               AS occurrence_count,
  COUNT(DISTINCT pb.vendor_id)::integer                           AS distinct_vendor_count,
  COUNT(DISTINCT pb.store_id)::integer                            AS distinct_store_count,
  ARRAY_AGG(pb.id ORDER BY pb.created_at)                         AS bill_ids,
  ARRAY_AGG(pb.vendor_bill_number ORDER BY pb.created_at)         AS bill_numbers_entered,
  ARRAY_AGG(v.vendor_name ORDER BY pb.created_at)                 AS vendor_names,
  ARRAY_AGG(s.name ORDER BY pb.created_at)                        AS store_names,
  ARRAY_AGG(pb.bill_date ORDER BY pb.created_at)                  AS bill_dates,
  ARRAY_AGG(pb.status ORDER BY pb.created_at)                     AS statuses,
  ARRAY_AGG(ROUND(pb.total_amount, 2) ORDER BY pb.created_at)     AS total_amounts,
  'DUPLICATE_REVIEW_REQUIRED'::text                               AS review_flag
FROM public.purchase_bill pb
JOIN public.vendors v ON v.id = pb.vendor_id
JOIN public.stores s ON s.id = pb.store_id
WHERE pb.status <> 'cancelled'
GROUP BY UPPER(BTRIM(pb.vendor_bill_number))
HAVING COUNT(*) > 1;

-- 4.5 Grants for Part 4 Reports (read-only)
REVOKE ALL ON public.unbilled_grn_report FROM anon;
REVOKE ALL ON public.vat_input_register FROM anon;
REVOKE ALL ON public.stock_vs_ledger_check FROM anon;
REVOKE ALL ON public.duplicate_bill_check FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_vat_input_register(date, date, uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_stock_vs_ledger_check(date, uuid) FROM anon;

GRANT SELECT ON public.unbilled_grn_report TO authenticated;
GRANT SELECT ON public.vat_input_register TO authenticated;
GRANT SELECT ON public.stock_vs_ledger_check TO authenticated;
GRANT SELECT ON public.duplicate_bill_check TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_vat_input_register(date, date, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_stock_vs_ledger_check(date, uuid) TO authenticated;
