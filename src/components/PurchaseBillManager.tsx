import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, FileSpreadsheet, RefreshCw, Trash2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  cancelPurchaseBill,
  createDraftPurchaseBill,
  deleteDraftPurchaseBill,
  fetchPurchaseBills,
  fetchUnbilledGrnLines,
  postPurchaseBill,
  type PurchaseBillRow,
  type UnbilledGrnLine,
} from "@/lib/grn-billing";
import { useStore } from "@/lib/store";
import { useStoreContext } from "@/lib/store-context";
import { money } from "@/lib/utils";

type SelectedGrnLineState = {
  selected: boolean;
  billedQty: number;
  billedAmount: number;
  overrideReason: string;
};

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function StatusBadge({ status }: { status: string }) {
  if (status === "posted") {
    return <Badge className="bg-green-100 text-green-800 border-green-200">Posted</Badge>;
  }
  if (status === "cancelled") {
    return <Badge variant="destructive">Cancelled</Badge>;
  }
  return <Badge variant="secondary">Draft</Badge>;
}

export function PurchaseBillManager({ onChanged }: { onChanged?: () => void }) {
  const { vendors, purchaseHeaders } = useStore();
  const { stores, currentStoreId, isAdmin } = useStoreContext();

  const defaultStoreId = currentStoreId ?? stores[0]?.id ?? "";
  const [formStoreId, setFormStoreId] = useState<string>(defaultStoreId);
  const [vendorId, setVendorId] = useState<string>("");
  const [selectedPurchaseId, setSelectedPurchaseId] = useState<string>("MANUAL");
  const [vendorBillNumber, setVendorBillNumber] = useState<string>("");
  const [billDate, setBillDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [vatRate, setVatRate] = useState<number>(13);

  const [unbilledLines, setUnbilledLines] = useState<UnbilledGrnLine[]>([]);
  const [selection, setSelection] = useState<Record<string, SelectedGrnLineState>>({});
  const [customTaxable, setCustomTaxable] = useState<string>("");
  const [bills, setBills] = useState<PurchaseBillRow[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (currentStoreId) {
      setFormStoreId(currentStoreId);
    } else if (!formStoreId && stores[0]) {
      setFormStoreId(stores[0].id);
    }
  }, [currentStoreId, stores, formStoreId]);

  const loadBills = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchPurchaseBills(currentStoreId);
      setBills(list);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load purchase bills");
    } finally {
      setLoading(false);
    }
  }, [currentStoreId]);

  const loadUnbilled = useCallback(async () => {
    if (!formStoreId || !vendorId) {
      setUnbilledLines([]);
      setSelection({});
      return;
    }
    try {
      const rows = await fetchUnbilledGrnLines(formStoreId, vendorId);
      setUnbilledLines(rows);
      setSelection((prev) => {
        const next: Record<string, SelectedGrnLineState> = {};
        for (const r of rows) {
          const existing = prev[r.grnLineId];
          const avail = Math.max(0, r.unbilledQty - r.draftBilledQty);
          next[r.grnLineId] = existing ?? {
            selected: false,
            billedQty: avail > 0 ? avail : r.unbilledQty,
            billedAmount: round2((avail > 0 ? avail : r.unbilledQty) * r.unitCost),
            overrideReason: "",
          };
        }
        return next;
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load unbilled GRN lines");
    }
  }, [formStoreId, vendorId]);

  useEffect(() => {
    loadBills();
  }, [loadBills]);

  useEffect(() => {
    loadUnbilled();
  }, [loadUnbilled]);

  function handleSelectPurchaseHeader(phId: string) {
    setSelectedPurchaseId(phId);
    if (phId === "MANUAL") return;
    const ph = purchaseHeaders.find((p) => p.id === phId);
    if (!ph) return;

    if (isAdmin && ph.storeId) setFormStoreId(ph.storeId);
    const matchedVendor =
      vendors.find((v) => v.id === ph.vendorId) ??
      vendors.find((v) => v.vendorName.trim().toLowerCase() === ph.supplierName.trim().toLowerCase());
    if (matchedVendor) setVendorId(matchedVendor.id);

    setVendorBillNumber(ph.supplierInvoiceNo?.trim() || ph.purchaseNo);
    if (/^\d{4}-\d{2}-\d{2}$/.test(ph.date)) setBillDate(ph.date);
    if (typeof ph.vatRate === "number" && ph.vatRate >= 0) setVatRate(ph.vatRate);
  }

  function updateSelection(line: UnbilledGrnLine, patch: Partial<SelectedGrnLineState>) {
    setSelection((prev) => {
      const cur = prev[line.grnLineId] ?? {
        selected: false,
        billedQty: line.unbilledQty,
        billedAmount: line.unbilledAmount,
        overrideReason: "",
      };
      const next = { ...cur, ...patch };
      if ("billedQty" in patch && !("billedAmount" in patch)) {
        next.billedAmount = round2(next.billedQty * line.unitCost);
      }
      return { ...prev, [line.grnLineId]: next };
    });
  }

  const chosenLines = useMemo(
    () =>
      unbilledLines
        .map((line) => ({ line, state: selection[line.grnLineId] }))
        .filter((x) => x.state?.selected),
    [unbilledLines, selection],
  );

  const computedSumAmount = useMemo(
    () => round2(chosenLines.reduce((s, x) => s + (x.state?.billedAmount ?? 0), 0)),
    [chosenLines],
  );

  const grnClearingValue = useMemo(
    () => round2(chosenLines.reduce((s, x) => s + (x.state?.billedQty ?? 0) * x.line.unitCost, 0)),
    [chosenLines],
  );

  const taxableAmount = customTaxable.trim() !== "" ? round2(Number(customTaxable) || 0) : computedSumAmount;
  const vatAmount = round2((taxableAmount * vatRate) / 100);
  const totalAmount = round2(taxableAmount + vatAmount);
  const priceVariance = round2(taxableAmount - grnClearingValue);

  async function handleSaveBill(postImmediately: boolean) {
    if (!formStoreId) {
      toast.error("Select a store");
      return;
    }
    if (!vendorId) {
      toast.error("Select a vendor");
      return;
    }
    if (!vendorBillNumber.trim()) {
      toast.error("Vendor bill number is required");
      return;
    }
    if (chosenLines.length === 0) {
      toast.error("Select at least one posted GRN line to bill");
      return;
    }

    for (const { line, state } of chosenLines) {
      if (!state || state.billedQty <= 0) {
        toast.error(`${line.grnNumber} (${line.itemName}): billed qty must be > 0`);
        return;
      }
    }

    setSaving(true);
    try {
      const billId = await createDraftPurchaseBill({
        vendorId,
        vendorBillNumber,
        billDate,
        storeId: formStoreId,
        taxableAmount,
        vatRate,
        vatAmount,
        totalAmount,
        lines: chosenLines.map(({ line, state }) => ({
          grnLineId: line.grnLineId,
          billedQty: state!.billedQty,
          billedAmount: state!.billedAmount,
          overrideReason: state!.overrideReason || null,
        })),
      });

      if (postImmediately) {
        await postPurchaseBill(billId);
        toast.success(`VAT Bill ${vendorBillNumber} posted (stock unchanged, accounting entries posted)`);
      } else {
        toast.success(`Draft VAT Bill ${vendorBillNumber} saved`);
      }

      setSelectedPurchaseId("MANUAL");
      setVendorBillNumber("");
      setCustomTaxable("");
      await Promise.all([loadBills(), loadUnbilled()]);
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save VAT bill");
    } finally {
      setSaving(false);
    }
  }

  async function handlePost(bill: PurchaseBillRow) {
    setBusyId(bill.id);
    try {
      await postPurchaseBill(bill.id);
      toast.success(`Bill ${bill.vendorBillNumber} posted`);
      await Promise.all([loadBills(), loadUnbilled()]);
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to post bill");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancel(bill: PurchaseBillRow) {
    setBusyId(bill.id);
    try {
      await cancelPurchaseBill(bill.id);
      toast.success(`Bill ${bill.vendorBillNumber} cancelled — reversing journal entry posted`);
      await Promise.all([loadBills(), loadUnbilled()]);
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to cancel bill");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteDraft(bill: PurchaseBillRow) {
    setBusyId(bill.id);
    try {
      await deleteDraftPurchaseBill(bill.id);
      toast.success(`Draft bill ${bill.vendorBillNumber} deleted`);
      await Promise.all([loadBills(), loadUnbilled()]);
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete draft bill");
    } finally {
      setBusyId(null);
    }
  }

  const filteredBills = useMemo(
    () => (statusFilter === "all" ? bills : bills.filter((b) => b.status === statusFilter)),
    [bills, statusFilter],
  );

  return (
    <div className="space-y-6">
      <Card className="p-4 sm:p-6">
        <div className="mb-4">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <FileSpreadsheet className="size-5 text-primary" /> New VAT Purchase Bill
          </h2>
          <p className="text-xs text-muted-foreground">
            Link one or more posted GRN lines (even across multiple GRNs). Posting does not alter stock and clears GRN Received Not Invoiced.
          </p>
        </div>

        <div className="mb-4">
          <Label className="text-xs">Purchase Header Reference (Optional Auto-Fill or Manual)</Label>
          <Select value={selectedPurchaseId} onValueChange={handleSelectPurchaseHeader}>
            <SelectTrigger>
              <SelectValue placeholder="Manual Entry or select from Purchases" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="MANUAL">Manual Entry</SelectItem>
              {purchaseHeaders.map((ph) => (
                <SelectItem key={ph.id} value={ph.id}>
                  {ph.purchaseNo}
                  {ph.supplierInvoiceNo ? ` (Bill: ${ph.supplierInvoiceNo})` : ""} — {ph.supplierName} ({ph.date})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <Label>Store *</Label>
            <Select
              value={formStoreId}
              onValueChange={setFormStoreId}
              disabled={!isAdmin && Boolean(currentStoreId)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select store" />
              </SelectTrigger>
              <SelectContent>
                {stores.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>Vendor *</Label>
            <Select value={vendorId} onValueChange={setVendorId}>
              <SelectTrigger>
                <SelectValue placeholder="Select vendor" />
              </SelectTrigger>
              <SelectContent>
                {vendors.map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    {v.vendorName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>Vendor Bill Number *</Label>
            <Input
              value={vendorBillNumber}
              onChange={(e) => setVendorBillNumber(e.target.value)}
              placeholder="e.g. INV-2026-001"
            />
          </div>

          <div>
            <Label>Bill Date *</Label>
            <Input type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} />
          </div>

          <div>
            <Label>VAT Rate (%)</Label>
            <Input
              type="number"
              min={0}
              max={100}
              step="0.01"
              value={vatRate}
              onChange={(e) => setVatRate(Math.max(0, Number(e.target.value) || 0))}
            />
          </div>
        </div>

        <div className="mt-6">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Unbilled Posted GRN Lines</h3>
            <Button type="button" variant="ghost" size="sm" onClick={loadUnbilled}>
              <RefreshCw className="mr-1 size-3.5" /> Refresh Unbilled
            </Button>
          </div>

          {!vendorId ? (
            <p className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
              Select a store and vendor above to load unbilled GRN lines.
            </p>
          ) : unbilledLines.length === 0 ? (
            <p className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
              No unbilled accepted GRN lines for this store &amp; vendor.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-xs">
                <thead className="bg-muted/40">
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="p-2 w-8">Pick</th>
                    <th className="p-2">GRN # / Date</th>
                    <th className="p-2">Item</th>
                    <th className="p-2 text-right">Accepted</th>
                    <th className="p-2 text-right">Remaining</th>
                    <th className="p-2 text-right">GRN Cost</th>
                    <th className="p-2 text-right w-24">Billed Qty</th>
                    <th className="p-2 text-right w-28">Billed Amount</th>
                    <th className="p-2 w-48">Override Reason (if over-billing)</th>
                  </tr>
                </thead>
                <tbody>
                  {unbilledLines.map((line) => {
                    const st = selection[line.grnLineId] ?? {
                      selected: false,
                      billedQty: line.unbilledQty,
                      billedAmount: line.unbilledAmount,
                      overrideReason: "",
                    };
                    const availableWithoutDraft = Math.max(0, line.unbilledQty - line.draftBilledQty);
                    const isOver = st.selected && st.billedQty > availableWithoutDraft;

                    return (
                      <tr key={line.grnLineId} className="border-b last:border-0">
                        <td className="p-2">
                          <Checkbox
                            checked={st.selected}
                            onCheckedChange={(checked) => updateSelection(line, { selected: Boolean(checked) })}
                          />
                        </td>
                        <td className="p-2">
                          <div className="font-medium">{line.grnNumber}</div>
                          <div className="text-[11px] text-muted-foreground">{line.grnDate}</div>
                        </td>
                        <td className="p-2">
                          [{line.itemCode}] {line.itemName}
                        </td>
                        <td className="p-2 text-right">{line.qtyAccepted}</td>
                        <td className="p-2 text-right">
                          <span className="font-medium">{line.unbilledQty}</span>
                          {line.draftBilledQty > 0 && (
                            <span className="block text-[10px] text-amber-600">
                              ({line.draftBilledQty} in draft)
                            </span>
                          )}
                        </td>
                        <td className="p-2 text-right">{money(line.unitCost)}</td>
                        <td className="p-2 text-right">
                          <Input
                            type="number"
                            min={1}
                            className={`h-8 text-right ${isOver ? "border-amber-500" : ""}`}
                            value={st.billedQty}
                            onChange={(e) =>
                              updateSelection(line, { billedQty: Math.max(0, Number(e.target.value) || 0) })
                            }
                          />
                        </td>
                        <td className="p-2 text-right">
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            className="h-8 text-right"
                            value={st.billedAmount}
                            onChange={(e) =>
                              updateSelection(line, { billedAmount: Math.max(0, Number(e.target.value) || 0) })
                            }
                          />
                        </td>
                        <td className="p-2">
                          <Input
                            className="h-8"
                            placeholder={isOver ? "Required for over-bill" : "Optional"}
                            value={st.overrideReason}
                            onChange={(e) => updateSelection(line, { overrideReason: e.target.value })}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 rounded-lg border bg-muted/20 p-4 sm:grid-cols-2 lg:grid-cols-5 items-end">
          <div>
            <Label className="text-xs">Taxable Amount (Override optional)</Label>
            <Input
              type="number"
              min={0}
              step="0.01"
              placeholder={String(computedSumAmount)}
              value={customTaxable}
              onChange={(e) => setCustomTaxable(e.target.value)}
            />
          </div>
          <div>
            <p className="text-xs text-muted-foreground">GRN Clearing Value</p>
            <p className="text-sm font-semibold">{money(grnClearingValue)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Price Variance (PPV)</p>
            <p
              className={`text-sm font-semibold ${
                priceVariance === 0
                  ? "text-foreground"
                  : priceVariance > 0
                    ? "text-amber-700"
                    : "text-emerald-700"
              }`}
            >
              {priceVariance > 0 ? `+${money(priceVariance)} Dr` : priceVariance < 0 ? `${money(Math.abs(priceVariance))} Cr` : "0.00"}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">VAT Input ({vatRate}%)</p>
            <p className="text-sm font-semibold">{money(vatAmount)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Vendor Payable (Total)</p>
            <p className="text-base font-bold">{money(totalAmount)}</p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" disabled={saving} onClick={() => handleSaveBill(false)}>
            Save Draft Bill
          </Button>
          <Button type="button" disabled={saving} onClick={() => handleSaveBill(true)}>
            <CheckCircle2 className="mr-1.5 size-4" /> Save &amp; Post VAT Bill
          </Button>
        </div>
      </Card>

      <Card className="p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold">VAT Purchase Bills ({filteredBills.length})</h3>
            <Button variant="ghost" size="sm" onClick={loadBills} disabled={loading} aria-label="Refresh VAT purchase bills">
              <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="posted">Posted</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {filteredBills.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">No VAT purchase bills found.</p>
        ) : (
          <div className="space-y-3">
            {filteredBills.map((bill) => (
              <div key={bill.id} className="rounded-lg border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{bill.vendorBillNumber}</span>
                      <StatusBadge status={bill.status} />
                      <span className="text-xs text-muted-foreground">{bill.billDate}</span>
                      <span className="text-xs font-medium">{bill.storeName}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Vendor: <span className="text-foreground font-medium">{bill.vendorName}</span>
                      {" · "}Taxable: {money(bill.taxableAmount)}
                      {" · "}VAT ({bill.vatRate}%): {money(bill.vatAmount)}
                      {" · "}Total: <span className="text-foreground font-semibold">{money(bill.totalAmount)}</span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {bill.status === "draft" && (
                      <>
                        <Button size="sm" disabled={busyId === bill.id} onClick={() => handlePost(bill)}>
                          <CheckCircle2 className="mr-1 size-3.5" /> Post Bill
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyId === bill.id}
                          onClick={() => handleDeleteDraft(bill)}
                        >
                          <Trash2 className="mr-1 size-3.5" /> Delete Draft
                        </Button>
                      </>
                    )}
                    {bill.status === "posted" && (
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={busyId === bill.id}
                        onClick={() => handleCancel(bill)}
                      >
                        <XCircle className="mr-1 size-3.5" /> Cancel Bill
                      </Button>
                    )}
                  </div>
                </div>

                {bill.links.length > 0 && (
                  <div className="mt-2 border-t pt-2 text-xs text-muted-foreground space-y-1">
                    {bill.links.map((lk) => (
                      <div key={lk.id} className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <span className="font-medium text-foreground">{lk.grnNumber}</span> — [{lk.itemCode}] {lk.itemName}
                          {lk.overrideReason && (
                            <span className="ml-2 text-amber-700">(Override: {lk.overrideReason})</span>
                          )}
                        </span>
                        <span>
                          Qty: <strong className="text-foreground">{lk.billedQty}</strong> · GRN Cost: {money(lk.billedQty * lk.grnUnitCost)} · Billed: <strong className="text-foreground">{money(lk.billedAmount)}</strong>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
