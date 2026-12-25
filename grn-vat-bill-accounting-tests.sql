-- ============================================================================
-- TEST SUITE: GRN, VAT PURCHASE BILL, ACCOUNTING & REPORTING MODULE
-- ============================================================================
-- Safe to run in Supabase SQL Editor or psql: wrapped in BEGIN ... ROLLBACK
-- so all test fixtures are rolled back cleanly at the end.
--
-- Covers:
--   1. GRN with partial acceptance (draft isolation + posting IN movement & JE)
--   2. One bill covering two GRNs (with Purchase Price Variance + VAT Input)
--   3. Over-billing attempt rejected by DB trigger (+ unbalanced JE rejection)
--   4. Cancellation of Purchase Bill and GRN (reversing movements & JEs, no deletes)
--   5. Read-only reports verification (including duplicate_bill_check)
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_store_id       uuid;
  v_vendor_id      uuid;
  v_vendor2_id     uuid;
  v_item1_id       uuid;
  v_item2_id       uuid;
  v_item1_code     text;
  v_item2_code     text;

  v_grn1_id        uuid;
  v_grn1_line_id   uuid;
  v_grn2_id        uuid;
  v_grn2_line_id   uuid;
  v_grn3_id        uuid;
  v_grn3_line_id   uuid;

  v_bill1_id       uuid;
  v_bill_part_id   uuid;
  v_bill_over_id   uuid;
  v_bill_dup1_id   uuid;
  v_bill_dup2_id   uuid;

  v_bad_je_id      uuid;
  v_inv_acct_id    uuid;
  v_ap_acct_id     uuid;

  v_count          integer;
  v_qty            integer;
  v_amt            numeric;
  v_lot_val_before numeric;
  v_lot_val_after  numeric;
  v_rejected       boolean;
BEGIN
  -- --------------------------------------------------------------------------
  -- Setup isolated test fixtures (rolled back at end of script)
  -- --------------------------------------------------------------------------
  INSERT INTO public.stores (name, address, phone, pan, vat_number)
  VALUES ('TEST Store GRN', 'Test Address', '9800000099', '999000111', '999000111')
  RETURNING id INTO v_store_id;

  INSERT INTO public.vendors (vendor_code, vendor_name, vat_number, vat_status)
  VALUES ('VEN-TEST-1', 'Test Supplier One Pvt Ltd', '600111222', 'VAT Registered')
  RETURNING id INTO v_vendor_id;

  INSERT INTO public.vendors (vendor_code, vendor_name, vat_number, vat_status)
  VALUES ('VEN-TEST-2', 'Test Supplier Two Pvt Ltd', '600333444', 'VAT Registered')
  RETURNING id INTO v_vendor2_id;

  v_item1_code := 'TST-001';
  v_item2_code := 'TST-002';

  INSERT INTO public.stock (code, name, category, unit, qty, purchase_price, selling_price, store_id)
  VALUES (v_item1_code, 'Test Phone Model A', 'Phone', 'PCS', 0, 100, 150, v_store_id)
  RETURNING id INTO v_item1_id;

  INSERT INTO public.stock (code, name, category, unit, qty, purchase_price, selling_price, store_id)
  VALUES (v_item2_code, 'Test Phone Model B', 'Phone', 'PCS', 0, 200, 280, v_store_id)
  RETURNING id INTO v_item2_id;

  -- ==========================================================================
  -- TEST 1: GRN WITH PARTIAL ACCEPTANCE
  -- ==========================================================================
  INSERT INTO public.grn_header (
    grn_number, grn_date, store_id, vendor_id, received_by, status, notes
  ) VALUES (
    'GRN-TEST-001', CURRENT_DATE, v_store_id, v_vendor_id, 'Receiver A', 'draft', 'Partial acceptance test'
  ) RETURNING id INTO v_grn1_id;

  -- 10 ordered/received, 7 accepted, 3 rejected @ 100.00
  INSERT INTO public.grn_line (
    grn_id, item_id, lot_or_batch, imei_list,
    qty_ordered, qty_received, qty_accepted, qty_rejected, unit_cost
  ) VALUES (
    v_grn1_id, v_item1_id, 'LOT-GRN-T1',
    ARRAY['350000000000001', '350000000000002', '350000000000003',
          '350000000000004', '350000000000005', '350000000000006', '350000000000007'],
    10, 10, 7, 3, 100.00
  ) RETURNING id INTO v_grn1_line_id;

  -- Verify draft GRN does NOT affect stock or journal
  SELECT COUNT(*) INTO v_count FROM public.stock_movement WHERE source_id = v_grn1_id;
  ASSERT v_count = 0, 'Draft GRN must not create stock_movement rows';

  SELECT qty INTO v_qty FROM public.stock WHERE id = v_item1_id;
  ASSERT v_qty = 0, 'Draft GRN must not change stock.qty';

  SELECT COUNT(*) INTO v_count FROM public.journal_entry WHERE grn_id = v_grn1_id;
  ASSERT v_count = 0, 'Draft GRN must not create journal entries';

  -- Post GRN-TEST-001
  PERFORM public.post_grn(v_grn1_id);

  -- Verify stock movement IN for qty_accepted (7) only
  SELECT COUNT(*), COALESCE(SUM(qty), 0) INTO v_count, v_qty
  FROM public.stock_movement
  WHERE source_type = 'GRN' AND source_id = v_grn1_id AND movement_type = 'IN';
  ASSERT v_count = 1 AND v_qty = 7, format('Expected 1 IN movement of qty 7, got %s rows / qty %s', v_count, v_qty);

  -- Verify stock_lots and stock.qty updated to 7
  SELECT qty INTO v_qty FROM public.stock WHERE id = v_item1_id;
  ASSERT v_qty = 7, format('Expected stock.qty = 7, got %s', v_qty);

  -- Verify GRN journal entry: Dr Inventory 700, Cr GRN Received Not Invoiced 700
  SELECT COALESCE(SUM(jl.debit), 0) INTO v_amt
  FROM public.journal_line jl
  JOIN public.journal_entry je ON je.id = jl.journal_entry_id
  JOIN public.chart_of_accounts coa ON coa.id = jl.account_id
  WHERE je.grn_id = v_grn1_id AND je.source_type = 'GRN' AND coa.account_name = 'Inventory';
  ASSERT v_amt = 700.00, format('Expected Inventory debit 700.00, got %s', v_amt);

  SELECT COALESCE(SUM(jl.credit), 0) INTO v_amt
  FROM public.journal_line jl
  JOIN public.journal_entry je ON je.id = jl.journal_entry_id
  JOIN public.chart_of_accounts coa ON coa.id = jl.account_id
  WHERE je.grn_id = v_grn1_id AND je.source_type = 'GRN' AND coa.account_name = 'GRN Received Not Invoiced';
  ASSERT v_amt = 700.00, format('Expected GRNI credit 700.00, got %s', v_amt);

  -- ==========================================================================
  -- TEST 2: ONE BILL COVERING TWO GRNs (WITH PURCHASE PRICE VARIANCE)
  -- ==========================================================================
  INSERT INTO public.grn_header (
    grn_number, grn_date, store_id, vendor_id, received_by, status
  ) VALUES (
    'GRN-TEST-002', CURRENT_DATE, v_store_id, v_vendor_id, 'Receiver A', 'draft'
  ) RETURNING id INTO v_grn2_id;

  -- 5 accepted @ 200.00 = 1000.00
  INSERT INTO public.grn_line (
    grn_id, item_id, lot_or_batch, qty_ordered, qty_received, qty_accepted, qty_rejected, unit_cost
  ) VALUES (
    v_grn2_id, v_item2_id, 'LOT-GRN-T2', 5, 5, 5, 0, 200.00
  ) RETURNING id INTO v_grn2_line_id;

  PERFORM public.post_grn(v_grn2_id);

  -- Record stock lot value before posting bill
  SELECT COALESCE(SUM(qty * purchase_price), 0) INTO v_lot_val_before
  FROM public.stock_lots WHERE store_id = v_store_id;

  -- Create bill covering GRN-TEST-001 (7 units billed @ 750 -> +50 PPV) + GRN-TEST-002 (5 units billed @ 1000)
  -- Taxable = 1750.00, VAT 13% = 227.50, Total = 1977.50
  INSERT INTO public.purchase_bill (
    vendor_id, vendor_bill_number, bill_date, store_id,
    taxable_amount, vat_rate, vat_amount, total_amount, status
  ) VALUES (
    v_vendor_id, 'VB-TEST-001', CURRENT_DATE, v_store_id,
    1750.00, 13, 227.50, 1977.50, 'draft'
  ) RETURNING id INTO v_bill1_id;

  INSERT INTO public.purchase_bill_grn (purchase_bill_id, grn_line_id, billed_qty, billed_amount)
  VALUES
    (v_bill1_id, v_grn1_line_id, 7, 750.00),
    (v_bill1_id, v_grn2_line_id, 5, 1000.00);

  PERFORM public.post_purchase_bill(v_bill1_id);

  -- Assert stock lots unchanged by bill posting
  SELECT COALESCE(SUM(qty * purchase_price), 0) INTO v_lot_val_after
  FROM public.stock_lots WHERE store_id = v_store_id;
  ASSERT v_lot_val_before = v_lot_val_after, 'Posting a purchase bill must not change stock';

  -- Verify bill JE: Dr GRNI 1700, Dr VAT Input 227.50, Dr PPV 50.00, Cr Vendor Payable 1977.50
  SELECT COALESCE(SUM(jl.debit), 0) INTO v_amt
  FROM public.journal_line jl
  JOIN public.journal_entry je ON je.id = jl.journal_entry_id
  JOIN public.chart_of_accounts coa ON coa.id = jl.account_id
  WHERE je.purchase_bill_id = v_bill1_id AND coa.account_name = 'GRN Received Not Invoiced';
  ASSERT v_amt = 1700.00, format('Expected GRNI debit 1700.00, got %s', v_amt);

  SELECT COALESCE(SUM(jl.debit), 0) INTO v_amt
  FROM public.journal_line jl
  JOIN public.journal_entry je ON je.id = jl.journal_entry_id
  JOIN public.chart_of_accounts coa ON coa.id = jl.account_id
  WHERE je.purchase_bill_id = v_bill1_id AND coa.account_name = 'VAT Input Recoverable';
  ASSERT v_amt = 227.50, format('Expected VAT Input debit 227.50, got %s', v_amt);

  SELECT COALESCE(SUM(jl.debit), 0) INTO v_amt
  FROM public.journal_line jl
  JOIN public.journal_entry je ON je.id = jl.journal_entry_id
  JOIN public.chart_of_accounts coa ON coa.id = jl.account_id
  WHERE je.purchase_bill_id = v_bill1_id AND coa.account_name = 'Purchase Price Variance';
  ASSERT v_amt = 50.00, format('Expected PPV debit 50.00, got %s', v_amt);

  SELECT COALESCE(SUM(jl.credit), 0) INTO v_amt
  FROM public.journal_line jl
  JOIN public.journal_entry je ON je.id = jl.journal_entry_id
  JOIN public.chart_of_accounts coa ON coa.id = jl.account_id
  WHERE je.purchase_bill_id = v_bill1_id AND coa.account_name = 'Vendor Payable';
  ASSERT v_amt = 1977.50, format('Expected Vendor Payable credit 1977.50, got %s', v_amt);

  -- Verify unbilled_grn_lines now empty for GRN-TEST-001 and GRN-TEST-002
  SELECT COUNT(*) INTO v_count
  FROM public.unbilled_grn_lines
  WHERE grn_id IN (v_grn1_id, v_grn2_id);
  ASSERT v_count = 0, 'Both GRNs should be fully billed';

  -- ==========================================================================
  -- TEST 3: OVER-BILLING ATTEMPT REJECTED (& UNBALANCED JE REJECTED)
  -- ==========================================================================
  INSERT INTO public.grn_header (
    grn_number, grn_date, store_id, vendor_id, received_by, status
  ) VALUES (
    'GRN-TEST-003', CURRENT_DATE, v_store_id, v_vendor_id, 'Receiver B', 'draft'
  ) RETURNING id INTO v_grn3_id;

  -- 4 accepted @ 150.00 = 600.00
  INSERT INTO public.grn_line (
    grn_id, item_id, lot_or_batch, qty_ordered, qty_received, qty_accepted, qty_rejected, unit_cost
  ) VALUES (
    v_grn3_id, v_item1_id, 'LOT-GRN-T3', 4, 4, 4, 0, 150.00
  ) RETURNING id INTO v_grn3_line_id;

  PERFORM public.post_grn(v_grn3_id);

  -- Partial bill for 3 of 4 units
  INSERT INTO public.purchase_bill (
    vendor_id, vendor_bill_number, bill_date, store_id,
    taxable_amount, vat_rate, vat_amount, total_amount, status
  ) VALUES (
    v_vendor_id, 'VB-TEST-PART', CURRENT_DATE, v_store_id,
    450.00, 13, 58.50, 508.50, 'draft'
  ) RETURNING id INTO v_bill_part_id;

  INSERT INTO public.purchase_bill_grn (purchase_bill_id, grn_line_id, billed_qty, billed_amount)
  VALUES (v_bill_part_id, v_grn3_line_id, 3, 450.00);

  PERFORM public.post_purchase_bill(v_bill_part_id);

  -- Verify 1 unit remains unbilled
  SELECT unbilled_qty INTO v_qty FROM public.unbilled_grn_lines WHERE grn_line_id = v_grn3_line_id;
  ASSERT v_qty = 1, format('Expected 1 unbilled unit remaining, got %s', v_qty);

  -- Attempt to bill 2 more units without override_reason (3 + 2 = 5 > 4) -> MUST FAIL
  INSERT INTO public.purchase_bill (
    vendor_id, vendor_bill_number, bill_date, store_id,
    taxable_amount, vat_rate, vat_amount, total_amount, status
  ) VALUES (
    v_vendor_id, 'VB-TEST-OVER', CURRENT_DATE, v_store_id,
    300.00, 13, 39.00, 339.00, 'draft'
  ) RETURNING id INTO v_bill_over_id;

  v_rejected := false;
  BEGIN
    INSERT INTO public.purchase_bill_grn (purchase_bill_id, grn_line_id, billed_qty, billed_amount, override_reason)
    VALUES (v_bill_over_id, v_grn3_line_id, 2, 300.00, NULL);
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  ASSERT v_rejected, 'Over-billing without override_reason should have been rejected';

  -- Also verify unbalanced journal entry is rejected
  v_inv_acct_id := public.get_account_id('Inventory');
  v_ap_acct_id  := public.get_account_id('Vendor Payable');

  v_rejected := false;
  BEGIN
    INSERT INTO public.journal_entry (entry_date, store_id, source_type, grn_id, description)
    VALUES (CURRENT_DATE, v_store_id, 'GRN', v_grn3_id, 'Unbalanced test entry')
    RETURNING id INTO v_bad_je_id;

    INSERT INTO public.journal_line (journal_entry_id, line_no, account_id, debit, credit, description)
    VALUES
      (v_bad_je_id, 1, v_inv_acct_id, 100.00, 0, 'Debit 100'),
      (v_bad_je_id, 2, v_ap_acct_id, 0, 90.00, 'Credit 90');

    PERFORM public.assert_journal_entry_balanced(v_bad_je_id);
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  ASSERT v_rejected, 'Unbalanced journal entry should have been rejected';

  -- ==========================================================================
  -- TEST 4: CANCELLATION (PURCHASE BILL & GRN)
  -- ==========================================================================
  -- 4a. Cancel partial bill VB-TEST-PART
  PERFORM public.cancel_purchase_bill(v_bill_part_id);

  -- Original JE preserved + reversing JE created
  SELECT COUNT(*) INTO v_count
  FROM public.journal_entry
  WHERE purchase_bill_id = v_bill_part_id;
  ASSERT v_count = 2, format('Expected 2 JEs (original + reversal) for cancelled bill, got %s', v_count);

  -- Unbilled qty restored to 4
  SELECT unbilled_qty INTO v_qty FROM public.unbilled_grn_lines WHERE grn_line_id = v_grn3_line_id;
  ASSERT v_qty = 4, format('Expected 4 unbilled units after bill cancellation, got %s', v_qty);

  -- 4b. Cancel GRN-TEST-003 (now possible because VB-TEST-PART is cancelled)
  PERFORM public.cancel_grn(v_grn3_id, 'Test GRN cancellation');

  -- Original IN + Reversing OUT in stock_movement (never deleted)
  SELECT COUNT(*) INTO v_count FROM public.stock_movement WHERE source_id = v_grn3_id;
  ASSERT v_count = 2, format('Expected 2 stock_movement rows (IN + OUT) for cancelled GRN, got %s', v_count);

  SELECT COALESCE(SUM(signed_qty), 0) INTO v_qty
  FROM public.stock_movement WHERE source_id = v_grn3_id;
  ASSERT v_qty = 0, format('Expected net stock movement = 0 after GRN cancel, got %s', v_qty);

  -- Original GRN JE + Reversing GRN_CANCEL JE (net Inventory effect = 0 for GRN-TEST-003)
  SELECT COUNT(*) INTO v_count FROM public.journal_entry WHERE grn_id = v_grn3_id;
  ASSERT v_count = 2, format('Expected 2 JEs (GRN + GRN_CANCEL) for cancelled GRN, got %s', v_count);

  SELECT COALESCE(SUM(jl.debit - jl.credit), 0) INTO v_amt
  FROM public.journal_line jl
  JOIN public.journal_entry je ON je.id = jl.journal_entry_id
  JOIN public.chart_of_accounts coa ON coa.id = jl.account_id
  WHERE je.grn_id = v_grn3_id AND coa.account_name = 'Inventory';
  ASSERT v_amt = 0.00, format('Expected net Inventory balance = 0 for cancelled GRN, got %s', v_amt);

  -- ==========================================================================
  -- REPORT CHECKS (including stock_vs_ledger_check & duplicate_bill_check)
  -- ==========================================================================
  -- Stock vs Ledger for test store should MATCH (1700.00 == 1700.00)
  SELECT COUNT(*) INTO v_count
  FROM public.get_stock_vs_ledger_check(CURRENT_DATE, v_store_id)
  WHERE stock_lots_value = 1700.00
    AND inventory_ledger_balance = 1700.00
    AND difference = 0.00
    AND status_flag = 'MATCH';
  ASSERT v_count = 1, 'Expected stock_vs_ledger_check to MATCH at 1700.00 for test store';

  -- Duplicate bill number check across two vendors
  INSERT INTO public.purchase_bill (
    vendor_id, vendor_bill_number, bill_date, store_id,
    taxable_amount, vat_rate, vat_amount, total_amount, status
  ) VALUES (
    v_vendor_id, 'DUP-INV-999', CURRENT_DATE, v_store_id,
    100.00, 13, 13.00, 113.00, 'draft'
  ) RETURNING id INTO v_bill_dup1_id;

  INSERT INTO public.purchase_bill (
    vendor_id, vendor_bill_number, bill_date, store_id,
    taxable_amount, vat_rate, vat_amount, total_amount, status
  ) VALUES (
    v_vendor2_id, ' dup-inv-999 ', CURRENT_DATE, v_store_id,
    200.00, 13, 26.00, 226.00, 'draft'
  ) RETURNING id INTO v_bill_dup2_id;

  SELECT COUNT(*) INTO v_count
  FROM public.duplicate_bill_check
  WHERE normalized_bill_number = 'DUP-INV-999'
    AND occurrence_count = 2
    AND distinct_vendor_count = 2;
  ASSERT v_count = 1, 'Expected duplicate_bill_check to flag DUP-INV-999 across 2 vendors';

  RAISE NOTICE 'ALL TESTS PASSED SUCCESSFULLY';
END $$;

-- Inspect report outputs inside transaction before rollback
SELECT * FROM public.unbilled_grn_report LIMIT 20;
SELECT * FROM public.get_vat_input_register(CURRENT_DATE - 30, CURRENT_DATE, NULL);
SELECT * FROM public.get_stock_vs_ledger_check(CURRENT_DATE, NULL);
SELECT * FROM public.duplicate_bill_check;

ROLLBACK;
