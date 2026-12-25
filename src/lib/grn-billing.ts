import { supabase } from "@/lib/supabase";

export type GrnStatus = "draft" | "posted" | "cancelled";
export type BillStatus = "draft" | "posted" | "cancelled";

export type StoreStockOption = {
  id: string;
  code: string;
  name: string;
  category: string;
  subCategory: string;
  brand: string;
  subBrand: string;
  model: string;
  unit: string;
  qty: number;
  purchasePrice: number;
  sellingPrice: number;
  storeId: string;
};

export type GrnLineRow = {
  id: string;
  grnId: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  lotOrBatch: string | null;
  imeiList: string[] | null;
  qtyOrdered: number | null;
  qtyReceived: number;
  qtyAccepted: number;
  qtyRejected: number;
  unitCost: number;
};

export type GrnHeaderRow = {
  id: string;
  grnNumber: string;
  grnDate: string;
  storeId: string;
  storeName: string;
  vendorId: string;
  vendorName: string;
  purchaseOrderId: string | null;
  receivedBy: string;
  status: GrnStatus;
  notes: string;
  createdAt: string;
  postedAt: string | null;
  lines: GrnLineRow[];
};

export type StockMovementRow = {
  id: string;
  storeId: string;
  storeName: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  lotId: string | null;
  lotNo: string;
  movementType: "IN" | "OUT";
  sourceType: "GRN" | "GRN_CANCEL";
  sourceId: string;
  sourceLineId: string | null;
  reversesMovementId: string | null;
  qty: number;
  signedQty: number;
  unitCost: number;
  totalCost: number;
  imeiList: string[] | null;
  movementDate: string;
  notes: string;
  createdAt: string;
};

export type UnbilledGrnLine = {
  grnLineId: string;
  grnId: string;
  grnNumber: string;
  grnDate: string;
  storeId: string;
  vendorId: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  lotOrBatch: string | null;
  qtyAccepted: number;
  billedQty: number;
  draftBilledQty: number;
  unbilledQty: number;
  unitCost: number;
  acceptedAmount: number;
  billedAmount: number;
  unbilledAmount: number;
};

export type PurchaseBillGrnRow = {
  id: string;
  purchaseBillId: string;
  grnLineId: string;
  grnNumber: string;
  itemCode: string;
  itemName: string;
  grnUnitCost: number;
  billedQty: number;
  billedAmount: number;
  overrideReason: string | null;
};

export type PurchaseBillRow = {
  id: string;
  vendorId: string;
  vendorName: string;
  vendorBillNumber: string;
  billDate: string;
  storeId: string;
  storeName: string;
  taxableAmount: number;
  vatRate: number;
  vatAmount: number;
  totalAmount: number;
  status: BillStatus;
  createdAt: string;
  links: PurchaseBillGrnRow[];
};

export type ChartOfAccountRow = {
  id: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  normalBalance: "DEBIT" | "CREDIT";
  isActive: boolean;
  description: string;
};

export type JournalLineRow = {
  id: string;
  journalEntryId: string;
  lineNo: number;
  accountId: string;
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
  description: string;
};

export type JournalEntryRow = {
  id: string;
  entryNumber: string;
  entryDate: string;
  storeId: string;
  storeName: string;
  sourceType: "GRN" | "GRN_CANCEL" | "PURCHASE_BILL" | "PURCHASE_BILL_CANCEL";
  grnId: string | null;
  purchaseBillId: string | null;
  reversesJournalId: string | null;
  description: string;
  status: string;
  createdAt: string;
  lines: JournalLineRow[];
};

export type UnbilledGrnReportRow = {
  storeId: string;
  storeName: string;
  vendorId: string;
  vendorCode: string;
  vendorName: string;
  grnId: string;
  grnNumber: string;
  grnDate: string;
  grnLineId: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  lotOrBatch: string | null;
  qtyAccepted: number;
  billedQty: number;
  unbilledQty: number;
  unitCost: number;
  unbilledAmount: number;
  daysAged: number;
  agingBucket: string;
};

export type VatInputRegisterRow = {
  purchaseBillId: string;
  storeId: string;
  storeName: string;
  vendorBillNumber: string;
  billDate: string;
  vendorId: string;
  vendorCode: string;
  vendorName: string;
  vendorVatNumber: string;
  taxableAmount: number;
  vatRate: number;
  vatAmount: number;
  totalAmount: number;
  grnNumbers: string[];
  grnNumbersCovered: string;
};

export type StockVsLedgerRow = {
  storeId: string;
  storeName: string;
  asOfDate: string;
  stockLotsValue: number;
  inventoryLedgerBalance: number;
  difference: number;
  statusFlag: "MATCH" | "MISMATCH_FLAGGED";
};

export type DuplicateBillRow = {
  normalizedBillNumber: string;
  occurrenceCount: number;
  distinctVendorCount: number;
  distinctStoreCount: number;
  billIds: string[];
  billNumbersEntered: string[];
  vendorNames: string[];
  storeNames: string[];
  billDates: string[];
  statuses: string[];
  totalAmounts: number[];
  reviewFlag: string;
};

export async function fetchStoreStockItems(storeId: string): Promise<StoreStockOption[]> {
  const { data, error } = await supabase
    .from("stock")
    .select("id, code, name, category, sub_category, brand, sub_brand, model, unit, qty, purchase_price, selling_price, store_id")
    .eq("store_id", storeId)
    .order("name");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: any) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    category: r.category ?? "General",
    subCategory: r.sub_category ?? "",
    brand: r.brand ?? "",
    subBrand: r.sub_brand ?? "",
    model: r.model ?? "",
    unit: r.unit ?? "PCS",
    qty: Number(r.qty ?? 0),
    purchasePrice: Number(r.purchase_price ?? 0),
    sellingPrice: Number(r.selling_price ?? 0),
    storeId: r.store_id,
  }));
}

export async function fetchAllStockCatalog(): Promise<StoreStockOption[]> {
  const { data, error } = await supabase
    .from("stock")
    .select("id, code, name, category, sub_category, brand, sub_brand, model, unit, qty, purchase_price, selling_price, store_id")
    .order("name");
  if (error) throw new Error(error.message);

  // Deduplicate by lowercase item name so multi-store picker shows each product once
  const byName = new Map<string, StoreStockOption>();
  for (const r of data ?? []) {
    const key = String(r.name ?? "").trim().toLowerCase();
    if (!key || byName.has(key)) continue;
    byName.set(key, {
      id: r.id,
      code: r.code,
      name: r.name,
      category: r.category ?? "General",
      subCategory: r.sub_category ?? "",
      brand: r.brand ?? "",
      subBrand: r.sub_brand ?? "",
      model: r.model ?? "",
      unit: r.unit ?? "PCS",
      qty: Number(r.qty ?? 0),
      purchasePrice: Number(r.purchase_price ?? 0),
      sellingPrice: Number(r.selling_price ?? 0),
      storeId: r.store_id,
    });
  }
  return Array.from(byName.values());
}

export async function resolveOrCreateStoreItem(
  sourceItem: StoreStockOption,
  targetStoreId: string,
): Promise<string> {
  if (sourceItem.storeId === targetStoreId) return sourceItem.id;

  const { data: existingByName } = await supabase
    .from("stock")
    .select("id")
    .eq("store_id", targetStoreId)
    .ilike("name", sourceItem.name.trim())
    .limit(1)
    .maybeSingle();

  if (existingByName?.id) return existingByName.id as string;

  let nextCode = "";
  const { data: codeData, error: codeErr } = await supabase.rpc("next_stock_code_for_store", {
    p_store_id: targetStoreId,
  });
  if (!codeErr && codeData) {
    nextCode = String(codeData);
  } else {
    nextCode = String(Date.now()).slice(-6);
  }

  const { data: created, error: insErr } = await supabase
    .from("stock")
    .insert({
      code: nextCode,
      name: sourceItem.name,
      category: sourceItem.category || "General",
      sub_category: sourceItem.subCategory || "",
      brand: sourceItem.brand || "",
      sub_brand: sourceItem.subBrand || "",
      model: sourceItem.model || "",
      unit: sourceItem.unit || "PCS",
      qty: 0,
      purchase_price: sourceItem.purchasePrice || 0,
      selling_price: sourceItem.sellingPrice || 0,
      store_id: targetStoreId,
    })
    .select("id")
    .single();

  if (insErr) throw new Error(`Failed to create item "${sourceItem.name}" in target store: ${insErr.message}`);
  return created.id as string;
}

export async function fetchNextGrnNumber(storeId: string): Promise<string> {
  const { data, error } = await supabase.rpc("next_grn_number", { p_store_id: storeId });
  if (error) throw new Error(error.message);
  return (data as string) || "GRN-0001";
}

export async function fetchGrns(storeId: string | null): Promise<GrnHeaderRow[]> {
  let q = supabase
    .from("grn_header")
    .select(`
      id, grn_number, grn_date, store_id, vendor_id, purchase_order_id,
      received_by, status, notes, created_at, posted_at,
      stores(name),
      vendors(vendor_name),
      grn_line(
        id, grn_id, item_id, lot_or_batch, imei_list,
        qty_ordered, qty_received, qty_accepted, qty_rejected, unit_cost,
        stock(code, name)
      )
    `)
    .order("created_at", { ascending: false });

  if (storeId) q = q.eq("store_id", storeId);

  const { data, error } = await q;
  if (error) throw new Error(error.message);

  return (data ?? []).map((g: any) => ({
    id: g.id,
    grnNumber: g.grn_number,
    grnDate: g.grn_date,
    storeId: g.store_id,
    storeName: g.stores?.name ?? "",
    vendorId: g.vendor_id,
    vendorName: g.vendors?.vendor_name ?? "",
    purchaseOrderId: g.purchase_order_id ?? null,
    receivedBy: g.received_by ?? "",
    status: g.status,
    notes: g.notes ?? "",
    createdAt: g.created_at,
    postedAt: g.posted_at ?? null,
    lines: (g.grn_line ?? []).map((l: any) => ({
      id: l.id,
      grnId: l.grn_id,
      itemId: l.item_id,
      itemCode: l.stock?.code ?? "",
      itemName: l.stock?.name ?? "",
      lotOrBatch: l.lot_or_batch ?? null,
      imeiList: l.imei_list ?? null,
      qtyOrdered: l.qty_ordered ?? null,
      qtyReceived: Number(l.qty_received),
      qtyAccepted: Number(l.qty_accepted),
      qtyRejected: Number(l.qty_rejected),
      unitCost: Number(l.unit_cost),
    })),
  }));
}

export async function createDraftGrn(params: {
  grnNumber: string;
  grnDate: string;
  storeId: string;
  vendorId: string;
  purchaseOrderId?: string | null;
  receivedBy: string;
  notes: string;
  lines: {
    itemId: string;
    lotOrBatch?: string | null;
    imeiList?: string[] | null;
    qtyOrdered?: number | null;
    qtyReceived: number;
    qtyAccepted: number;
    qtyRejected: number;
    unitCost: number;
  }[];
}): Promise<string> {
  const { data: header, error: hErr } = await supabase
    .from("grn_header")
    .insert({
      grn_number: params.grnNumber.trim(),
      grn_date: params.grnDate,
      store_id: params.storeId,
      vendor_id: params.vendorId,
      purchase_order_id: params.purchaseOrderId || null,
      received_by: params.receivedBy.trim(),
      status: "draft",
      notes: params.notes.trim(),
    })
    .select("id")
    .single();

  if (hErr) throw new Error(hErr.message);
  const grnId = header.id as string;

  const linePayload = params.lines.map((l) => ({
    grn_id: grnId,
    item_id: l.itemId,
    lot_or_batch: l.lotOrBatch?.trim() || null,
    imei_list: l.imeiList && l.imeiList.length > 0 ? l.imeiList : null,
    qty_ordered: l.qtyOrdered ?? null,
    qty_received: l.qtyReceived,
    qty_accepted: l.qtyAccepted,
    qty_rejected: l.qtyRejected,
    unit_cost: l.unitCost,
  }));

  const { error: lErr } = await supabase.from("grn_line").insert(linePayload);
  if (lErr) {
    await supabase.from("grn_header").delete().eq("id", grnId);
    throw new Error(lErr.message);
  }

  return grnId;
}

export async function postGrn(grnId: string): Promise<void> {
  const { error } = await supabase.rpc("post_grn", { p_grn_id: grnId });
  if (error) throw new Error(error.message);
}

export async function cancelGrn(grnId: string, reason: string): Promise<void> {
  const { error } = await supabase.rpc("cancel_grn", {
    p_grn_id: grnId,
    p_reason: reason,
  });
  if (error) throw new Error(error.message);
}

export async function deleteDraftGrn(grnId: string): Promise<void> {
  const { error } = await supabase.from("grn_header").delete().eq("id", grnId);
  if (error) throw new Error(error.message);
}

export async function fetchStockMovements(storeId: string | null): Promise<StockMovementRow[]> {
  let q = supabase
    .from("stock_movement")
    .select(`
      id, store_id, item_id, lot_id, lot_no, movement_type, source_type,
      source_id, source_line_id, reverses_movement_id, qty, signed_qty,
      unit_cost, total_cost, imei_list, movement_date, notes, created_at,
      stores(name),
      stock(code, name)
    `)
    .order("created_at", { ascending: false })
    .limit(500);

  if (storeId) q = q.eq("store_id", storeId);

  const { data, error } = await q;
  if (error) throw new Error(error.message);

  return (data ?? []).map((m: any) => ({
    id: m.id,
    storeId: m.store_id,
    storeName: m.stores?.name ?? "",
    itemId: m.item_id,
    itemCode: m.stock?.code ?? "",
    itemName: m.stock?.name ?? "",
    lotId: m.lot_id ?? null,
    lotNo: m.lot_no ?? "",
    movementType: m.movement_type,
    sourceType: m.source_type,
    sourceId: m.source_id,
    sourceLineId: m.source_line_id ?? null,
    reversesMovementId: m.reverses_movement_id ?? null,
    qty: Number(m.qty),
    signedQty: Number(m.signed_qty),
    unitCost: Number(m.unit_cost),
    totalCost: Number(m.total_cost),
    imeiList: m.imei_list ?? null,
    movementDate: m.movement_date,
    notes: m.notes ?? "",
    createdAt: m.created_at,
  }));
}

export async function fetchUnbilledGrnLines(
  storeId: string | null,
  vendorId?: string | null,
): Promise<UnbilledGrnLine[]> {
  let q = supabase.from("unbilled_grn_lines").select("*").order("grn_date", { ascending: true });
  if (storeId) q = q.eq("store_id", storeId);
  if (vendorId) q = q.eq("vendor_id", vendorId);

  const { data, error } = await q;
  if (error) throw new Error(error.message);

  return (data ?? []).map((r: any) => ({
    grnLineId: r.grn_line_id,
    grnId: r.grn_id,
    grnNumber: r.grn_number,
    grnDate: r.grn_date,
    storeId: r.store_id,
    vendorId: r.vendor_id,
    itemId: r.item_id,
    itemCode: r.item_code,
    itemName: r.item_name,
    lotOrBatch: r.lot_or_batch ?? null,
    qtyAccepted: Number(r.qty_accepted),
    billedQty: Number(r.billed_qty),
    draftBilledQty: Number(r.draft_billed_qty),
    unbilledQty: Number(r.unbilled_qty),
    unitCost: Number(r.unit_cost),
    acceptedAmount: Number(r.accepted_amount),
    billedAmount: Number(r.billed_amount),
    unbilledAmount: Number(r.unbilled_amount),
  }));
}

export async function fetchPurchaseBills(storeId: string | null): Promise<PurchaseBillRow[]> {
  let q = supabase
    .from("purchase_bill")
    .select(`
      id, vendor_id, vendor_bill_number, bill_date, store_id,
      taxable_amount, vat_rate, vat_amount, total_amount, status, created_at,
      stores(name),
      vendors(vendor_name),
      purchase_bill_grn(
        id, purchase_bill_id, grn_line_id, billed_qty, billed_amount, override_reason,
        grn_line(unit_cost, grn_header(grn_number), stock(code, name))
      )
    `)
    .order("created_at", { ascending: false });

  if (storeId) q = q.eq("store_id", storeId);

  const { data, error } = await q;
  if (error) throw new Error(error.message);

  return (data ?? []).map((b: any) => ({
    id: b.id,
    vendorId: b.vendor_id,
    vendorName: b.vendors?.vendor_name ?? "",
    vendorBillNumber: b.vendor_bill_number,
    billDate: b.bill_date,
    storeId: b.store_id,
    storeName: b.stores?.name ?? "",
    taxableAmount: Number(b.taxable_amount),
    vatRate: Number(b.vat_rate),
    vatAmount: Number(b.vat_amount),
    totalAmount: Number(b.total_amount),
    status: b.status,
    createdAt: b.created_at,
    links: (b.purchase_bill_grn ?? []).map((l: any) => ({
      id: l.id,
      purchaseBillId: l.purchase_bill_id,
      grnLineId: l.grn_line_id,
      grnNumber: l.grn_line?.grn_header?.grn_number ?? "",
      itemCode: l.grn_line?.stock?.code ?? "",
      itemName: l.grn_line?.stock?.name ?? "",
      grnUnitCost: Number(l.grn_line?.unit_cost ?? 0),
      billedQty: Number(l.billed_qty),
      billedAmount: Number(l.billed_amount),
      overrideReason: l.override_reason ?? null,
    })),
  }));
}

export async function createDraftPurchaseBill(params: {
  vendorId: string;
  vendorBillNumber: string;
  billDate: string;
  storeId: string;
  taxableAmount: number;
  vatRate: number;
  vatAmount: number;
  totalAmount: number;
  lines: {
    grnLineId: string;
    billedQty: number;
    billedAmount: number;
    overrideReason?: string | null;
  }[];
}): Promise<string> {
  const { data: bill, error: bErr } = await supabase
    .from("purchase_bill")
    .insert({
      vendor_id: params.vendorId,
      vendor_bill_number: params.vendorBillNumber.trim(),
      bill_date: params.billDate,
      store_id: params.storeId,
      taxable_amount: params.taxableAmount,
      vat_rate: params.vatRate,
      vat_amount: params.vatAmount,
      total_amount: params.totalAmount,
      status: "draft",
    })
    .select("id")
    .single();

  if (bErr) throw new Error(bErr.message);
  const billId = bill.id as string;

  const linkPayload = params.lines.map((l) => ({
    purchase_bill_id: billId,
    grn_line_id: l.grnLineId,
    billed_qty: l.billedQty,
    billed_amount: l.billedAmount,
    override_reason: l.overrideReason?.trim() || null,
  }));

  const { error: lErr } = await supabase.from("purchase_bill_grn").insert(linkPayload);
  if (lErr) {
    await supabase.from("purchase_bill").delete().eq("id", billId);
    throw new Error(lErr.message);
  }

  return billId;
}

export async function postPurchaseBill(billId: string): Promise<void> {
  const { error } = await supabase.rpc("post_purchase_bill", { p_bill_id: billId });
  if (error) throw new Error(error.message);
}

export async function cancelPurchaseBill(billId: string): Promise<void> {
  const { error } = await supabase.rpc("cancel_purchase_bill", { p_bill_id: billId });
  if (error) throw new Error(error.message);
}

export async function deleteDraftPurchaseBill(billId: string): Promise<void> {
  const { error } = await supabase.from("purchase_bill").delete().eq("id", billId);
  if (error) throw new Error(error.message);
}

export async function fetchChartOfAccounts(): Promise<ChartOfAccountRow[]> {
  const { data, error } = await supabase
    .from("chart_of_accounts")
    .select("*")
    .order("account_code");
  if (error) throw new Error(error.message);
  return (data ?? []).map((a: any) => ({
    id: a.id,
    accountCode: a.account_code,
    accountName: a.account_name,
    accountType: a.account_type,
    normalBalance: a.normal_balance,
    isActive: Boolean(a.is_active),
    description: a.description ?? "",
  }));
}

export async function fetchJournalEntries(storeId: string | null): Promise<JournalEntryRow[]> {
  let q = supabase
    .from("journal_entry")
    .select(`
      id, entry_number, entry_date, store_id, source_type, grn_id,
      purchase_bill_id, reverses_journal_id, description, status, created_at,
      stores(name),
      journal_line(
        id, journal_entry_id, line_no, account_id, debit, credit, description,
        chart_of_accounts(account_code, account_name)
      )
    `)
    .order("created_at", { ascending: false })
    .limit(300);

  if (storeId) q = q.eq("store_id", storeId);

  const { data, error } = await q;
  if (error) throw new Error(error.message);

  return (data ?? []).map((je: any) => ({
    id: je.id,
    entryNumber: je.entry_number,
    entryDate: je.entry_date,
    storeId: je.store_id,
    storeName: je.stores?.name ?? "",
    sourceType: je.source_type,
    grnId: je.grn_id ?? null,
    purchaseBillId: je.purchase_bill_id ?? null,
    reversesJournalId: je.reverses_journal_id ?? null,
    description: je.description ?? "",
    status: je.status,
    createdAt: je.created_at,
    lines: (je.journal_line ?? [])
      .slice()
      .sort((a: any, b: any) => a.line_no - b.line_no)
      .map((jl: any) => ({
        id: jl.id,
        journalEntryId: jl.journal_entry_id,
        lineNo: Number(jl.line_no),
        accountId: jl.account_id,
        accountCode: jl.chart_of_accounts?.account_code ?? "",
        accountName: jl.chart_of_accounts?.account_name ?? "",
        debit: Number(jl.debit),
        credit: Number(jl.credit),
        description: jl.description ?? "",
      })),
  }));
}

export async function fetchUnbilledGrnReport(storeId: string | null): Promise<UnbilledGrnReportRow[]> {
  let q = supabase.from("unbilled_grn_report").select("*");
  if (storeId) q = q.eq("store_id", storeId);
  const { data, error } = await q;
  if (error) throw new Error(error.message);

  return (data ?? []).map((r: any) => ({
    storeId: r.store_id,
    storeName: r.store_name,
    vendorId: r.vendor_id,
    vendorCode: r.vendor_code,
    vendorName: r.vendor_name,
    grnId: r.grn_id,
    grnNumber: r.grn_number,
    grnDate: r.grn_date,
    grnLineId: r.grn_line_id,
    itemId: r.item_id,
    itemCode: r.item_code,
    itemName: r.item_name,
    lotOrBatch: r.lot_or_batch ?? null,
    qtyAccepted: Number(r.qty_accepted),
    billedQty: Number(r.billed_qty),
    unbilledQty: Number(r.unbilled_qty),
    unitCost: Number(r.unit_cost),
    unbilledAmount: Number(r.unbilled_amount),
    daysAged: Number(r.days_aged),
    agingBucket: r.aging_bucket,
  }));
}

export async function fetchVatInputRegister(
  fromDate: string,
  toDate: string,
  storeId: string | null,
): Promise<VatInputRegisterRow[]> {
  const { data, error } = await supabase.rpc("get_vat_input_register", {
    p_from_date: fromDate,
    p_to_date: toDate,
    p_store_id: storeId,
  });
  if (error) throw new Error(error.message);

  return (data ?? []).map((r: any) => ({
    purchaseBillId: r.purchase_bill_id,
    storeId: r.store_id,
    storeName: r.store_name,
    vendorBillNumber: r.vendor_bill_number,
    billDate: r.bill_date,
    vendorId: r.vendor_id,
    vendorCode: r.vendor_code,
    vendorName: r.vendor_name,
    vendorVatNumber: r.vendor_vat_number ?? "",
    taxableAmount: Number(r.taxable_amount),
    vatRate: Number(r.vat_rate),
    vatAmount: Number(r.vat_amount),
    totalAmount: Number(r.total_amount),
    grnNumbers: r.grn_numbers ?? [],
    grnNumbersCovered: r.grn_numbers_covered ?? "",
  }));
}

export async function fetchStockVsLedgerCheck(
  asOfDate: string,
  storeId: string | null,
): Promise<StockVsLedgerRow[]> {
  const { data, error } = await supabase.rpc("get_stock_vs_ledger_check", {
    p_as_of_date: asOfDate,
    p_store_id: storeId,
  });
  if (error) throw new Error(error.message);

  return (data ?? []).map((r: any) => ({
    storeId: r.store_id,
    storeName: r.store_name,
    asOfDate: r.as_of_date,
    stockLotsValue: Number(r.stock_lots_value),
    inventoryLedgerBalance: Number(r.inventory_ledger_balance),
    difference: Number(r.difference),
    statusFlag: r.status_flag,
  }));
}

export async function fetchDuplicateBillCheck(): Promise<DuplicateBillRow[]> {
  const { data, error } = await supabase.from("duplicate_bill_check").select("*");
  if (error) throw new Error(error.message);

  return (data ?? []).map((r: any) => ({
    normalizedBillNumber: r.normalized_bill_number,
    occurrenceCount: Number(r.occurrence_count),
    distinctVendorCount: Number(r.distinct_vendor_count),
    distinctStoreCount: Number(r.distinct_store_count),
    billIds: r.bill_ids ?? [],
    billNumbersEntered: r.bill_numbers_entered ?? [],
    vendorNames: r.vendor_names ?? [],
    storeNames: r.store_names ?? [],
    billDates: r.bill_dates ?? [],
    statuses: r.statuses ?? [],
    totalAmounts: (r.total_amounts ?? []).map(Number),
    reviewFlag: r.review_flag,
  }));
}
