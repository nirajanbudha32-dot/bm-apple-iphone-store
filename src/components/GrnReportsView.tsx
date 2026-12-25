import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, FileBarChart2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  fetchDuplicateBillCheck,
  fetchStockVsLedgerCheck,
  fetchUnbilledGrnReport,
  fetchVatInputRegister,
  type DuplicateBillRow,
  type StockVsLedgerRow,
  type UnbilledGrnReportRow,
  type VatInputRegisterRow,
} from "@/lib/grn-billing";
import { exportRows } from "@/lib/excel";
import { useStoreContext } from "@/lib/store-context";
import { money } from "@/lib/utils";

export function GrnReportsView({ refreshKey }: { refreshKey?: number }) {
  const { stores, currentStoreId, isAdmin } = useStoreContext();

  const today = new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 8)}01`;

  const [reportStoreId, setReportStoreId] = useState<string>(currentStoreId ?? "ALL");
  const [fromDate, setFromDate] = useState<string>(monthStart);
  const [toDate, setToDate] = useState<string>(today);
  const [asOfDate, setAsOfDate] = useState<string>(today);

  const [unbilledRows, setUnbilledRows] = useState<UnbilledGrnReportRow[]>([]);
  const [vatRows, setVatRows] = useState<VatInputRegisterRow[]>([]);
  const [reconRows, setReconRows] = useState<StockVsLedgerRow[]>([]);
  const [dupRows, setDupRows] = useState<DuplicateBillRow[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    if (currentStoreId) {
      setReportStoreId(currentStoreId);
    } else if (!isAdmin && stores[0]) {
      setReportStoreId(stores[0].id);
    }
  }, [currentStoreId, isAdmin, stores]);

  const effectiveStoreId = reportStoreId === "ALL" ? null : reportStoreId;

  const loadAllReports = useCallback(async () => {
    setLoading(true);
    try {
      const [u, v, s, d] = await Promise.all([
        fetchUnbilledGrnReport(effectiveStoreId),
        fetchVatInputRegister(fromDate, toDate, effectiveStoreId),
        fetchStockVsLedgerCheck(asOfDate, effectiveStoreId),
        fetchDuplicateBillCheck(),
      ]);
      setUnbilledRows(u);
      setVatRows(v);
      setReconRows(s);
      setDupRows(d);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load reports");
    } finally {
      setLoading(false);
    }
  }, [effectiveStoreId, fromDate, toDate, asOfDate]);

  useEffect(() => {
    loadAllReports();
  }, [loadAllReports, refreshKey]);

  const unbilledTotalAmt = unbilledRows.reduce((s, r) => s + r.unbilledAmount, 0);
  const vatTotalTaxable = vatRows.reduce((s, r) => s + r.taxableAmount, 0);
  const vatTotalVat = vatRows.reduce((s, r) => s + r.vatAmount, 0);

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-[210px]">
              <Label className="text-xs">Store Filter</Label>
              <Select
                value={reportStoreId}
                onValueChange={setReportStoreId}
                disabled={!isAdmin && Boolean(currentStoreId)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {isAdmin && <SelectItem value="ALL">All Stores</SelectItem>}
                  {stores.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">VAT From</Label>
              <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs">VAT To</Label>
              <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs">Stock vs Ledger As Of</Label>
              <Input type="date" value={asOfDate} onChange={(e) => setAsOfDate(e.target.value)} />
            </div>
          </div>

          <Button onClick={loadAllReports} disabled={loading} size="sm">
            <RefreshCw className={`mr-1.5 size-4 ${loading ? "animate-spin" : ""}`} /> Refresh Reports
          </Button>
        </div>
      </Card>

      <Tabs defaultValue="unbilled">
        <TabsList className="flex h-10 w-full overflow-x-auto overflow-y-hidden p-1 sm:w-auto">
          <TabsTrigger value="unbilled" className="text-xs sm:text-sm">
            Unbilled GRNs ({unbilledRows.length})
          </TabsTrigger>
          <TabsTrigger value="vat" className="text-xs sm:text-sm">
            VAT Input Register ({vatRows.length})
          </TabsTrigger>
          <TabsTrigger value="recon" className="text-xs sm:text-sm">
            Stock vs Ledger ({reconRows.length})
          </TabsTrigger>
          <TabsTrigger value="dup" className="text-xs sm:text-sm">
            Duplicate Bills ({dupRows.length})
          </TabsTrigger>
        </TabsList>

        {/* 1. Unbilled GRN Report */}
        <TabsContent value="unbilled">
          <Card className="p-4 sm:p-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold flex items-center gap-2">
                  <FileBarChart2 className="size-4 text-primary" /> Unbilled GRN Report
                </h3>
                <p className="text-xs text-muted-foreground">
                  Posted GRN lines not fully billed, aged by days since GRN date · Total Unbilled:{" "}
                  <strong className="text-foreground">{money(unbilledTotalAmt)}</strong>
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={unbilledRows.length === 0}
                onClick={() =>
                  exportRows(
                    unbilledRows.map((r) => ({
                      Store: r.storeName,
                      Vendor: r.vendorName,
                      GRN_Number: r.grnNumber,
                      GRN_Date: r.grnDate,
                      ItemCode: r.itemCode,
                      ItemName: r.itemName,
                      AcceptedQty: r.qtyAccepted,
                      BilledQty: r.billedQty,
                      UnbilledQty: r.unbilledQty,
                      UnitCost: r.unitCost,
                      UnbilledAmount: r.unbilledAmount,
                      DaysAged: r.daysAged,
                      AgingBucket: r.agingBucket,
                    })),
                    "UnbilledGRN",
                    "unbilled_grn_report.xlsx",
                  )
                }
              >
                <Download className="mr-1.5 size-4" /> Export Excel
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3">Store</th>
                    <th className="py-2 pr-3">Vendor</th>
                    <th className="py-2 pr-3">GRN # / Date</th>
                    <th className="py-2 pr-3">Item</th>
                    <th className="py-2 pr-3 text-right">Accepted</th>
                    <th className="py-2 pr-3 text-right">Billed</th>
                    <th className="py-2 pr-3 text-right">Unbilled Qty</th>
                    <th className="py-2 pr-3 text-right">Unbilled Amount</th>
                    <th className="py-2 text-right">Age</th>
                  </tr>
                </thead>
                <tbody>
                  {unbilledRows.map((r) => (
                    <tr key={r.grnLineId} className="border-b last:border-0">
                      <td className="py-2 pr-3">{r.storeName}</td>
                      <td className="py-2 pr-3">{r.vendorName}</td>
                      <td className="py-2 pr-3">
                        <span className="font-medium">{r.grnNumber}</span>
                        <span className="block text-[11px] text-muted-foreground">{r.grnDate}</span>
                      </td>
                      <td className="py-2 pr-3">
                        [{r.itemCode}] {r.itemName}
                      </td>
                      <td className="py-2 pr-3 text-right">{r.qtyAccepted}</td>
                      <td className="py-2 pr-3 text-right">{r.billedQty}</td>
                      <td className="py-2 pr-3 text-right font-semibold">{r.unbilledQty}</td>
                      <td className="py-2 pr-3 text-right font-semibold">{money(r.unbilledAmount)}</td>
                      <td className="py-2 text-right">
                        <Badge variant={r.daysAged > 30 ? "destructive" : "secondary"} className="text-[10px]">
                          {r.daysAged}d ({r.agingBucket})
                        </Badge>
                      </td>
                    </tr>
                  ))}
                  {unbilledRows.length === 0 && (
                    <tr>
                      <td colSpan={9} className="py-6 text-center text-muted-foreground">
                        All posted GRNs are fully billed.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>

        {/* 2. VAT Input Register */}
        <TabsContent value="vat">
          <Card className="p-4 sm:p-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold">VAT Input Register</h3>
                <p className="text-xs text-muted-foreground">
                  Posted VAT purchase bills ({fromDate} to {toDate}) · Taxable:{" "}
                  <strong className="text-foreground">{money(vatTotalTaxable)}</strong> · Input VAT:{" "}
                  <strong className="text-foreground">{money(vatTotalVat)}</strong>
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={vatRows.length === 0}
                onClick={() =>
                  exportRows(
                    vatRows.map((r) => ({
                      Store: r.storeName,
                      VendorBillNo: r.vendorBillNumber,
                      BillDate: r.billDate,
                      VendorName: r.vendorName,
                      VendorVATNo: r.vendorVatNumber,
                      TaxableAmount: r.taxableAmount,
                      VATRate: r.vatRate,
                      VATAmount: r.vatAmount,
                      TotalAmount: r.totalAmount,
                      GRNsCovered: r.grnNumbersCovered,
                    })),
                    "VATInputRegister",
                    "vat_input_register.xlsx",
                  )
                }
              >
                <Download className="mr-1.5 size-4" /> Export Excel
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3">Bill Date</th>
                    <th className="py-2 pr-3">Store</th>
                    <th className="py-2 pr-3">Vendor Bill #</th>
                    <th className="py-2 pr-3">Vendor</th>
                    <th className="py-2 pr-3 text-right">Taxable</th>
                    <th className="py-2 pr-3 text-right">VAT</th>
                    <th className="py-2 pr-3 text-right">Total</th>
                    <th className="py-2">GRNs Covered</th>
                  </tr>
                </thead>
                <tbody>
                  {vatRows.map((r) => (
                    <tr key={r.purchaseBillId} className="border-b last:border-0">
                      <td className="py-2 pr-3">{r.billDate}</td>
                      <td className="py-2 pr-3">{r.storeName}</td>
                      <td className="py-2 pr-3 font-medium">{r.vendorBillNumber}</td>
                      <td className="py-2 pr-3">
                        {r.vendorName}
                        {r.vendorVatNumber && (
                          <span className="block text-[10px] text-muted-foreground">VAT: {r.vendorVatNumber}</span>
                        )}
                      </td>
                      <td className="py-2 pr-3 text-right">{money(r.taxableAmount)}</td>
                      <td className="py-2 pr-3 text-right font-semibold">{money(r.vatAmount)}</td>
                      <td className="py-2 pr-3 text-right">{money(r.totalAmount)}</td>
                      <td className="py-2">{r.grnNumbersCovered || "—"}</td>
                    </tr>
                  ))}
                  {vatRows.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-6 text-center text-muted-foreground">
                        No posted VAT bills in this date range.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>

        {/* 3. Stock vs Ledger Check */}
        <TabsContent value="recon">
          <Card className="p-4 sm:p-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold">Stock vs. Inventory Ledger Check</h3>
                <p className="text-xs text-muted-foreground">
                  Compares total value in stock_lots against Inventory account balance as of {asOfDate}. Read-only: flags mismatches without auto-correcting.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={reconRows.length === 0}
                onClick={() =>
                  exportRows(
                    reconRows.map((r) => ({
                      Store: r.storeName,
                      AsOfDate: r.asOfDate,
                      StockLotsValue: r.stockLotsValue,
                      InventoryLedgerBalance: r.inventoryLedgerBalance,
                      Difference: r.difference,
                      Status: r.statusFlag,
                    })),
                    "StockVsLedger",
                    "stock_vs_ledger_check.xlsx",
                  )
                }
              >
                <Download className="mr-1.5 size-4" /> Export Excel
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3">Store</th>
                    <th className="py-2 pr-3">As Of Date</th>
                    <th className="py-2 pr-3 text-right">Stock Lots Value</th>
                    <th className="py-2 pr-3 text-right">Inventory Ledger Balance</th>
                    <th className="py-2 pr-3 text-right">Difference</th>
                    <th className="py-2">Flag</th>
                  </tr>
                </thead>
                <tbody>
                  {reconRows.map((r) => (
                    <tr key={r.storeId} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-medium">{r.storeName}</td>
                      <td className="py-2 pr-3">{r.asOfDate}</td>
                      <td className="py-2 pr-3 text-right">{money(r.stockLotsValue)}</td>
                      <td className="py-2 pr-3 text-right">{money(r.inventoryLedgerBalance)}</td>
                      <td className="py-2 pr-3 text-right font-semibold">{money(r.difference)}</td>
                      <td className="py-2">
                        {r.statusFlag === "MATCH" ? (
                          <Badge className="bg-green-100 text-green-800 border-green-200 gap-1">
                            <CheckCircle2 className="size-3" /> MATCH
                          </Badge>
                        ) : (
                          <Badge variant="destructive" className="gap-1">
                            <AlertTriangle className="size-3" /> MISMATCH_FLAGGED
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>

        {/* 4. Duplicate Bill Check */}
        <TabsContent value="dup">
          <Card className="p-4 sm:p-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold">Duplicate Bill Number Check</h3>
                <p className="text-xs text-muted-foreground">
                  Normalized vendor bill numbers entered more than once across vendors or stores, flagged for review.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={dupRows.length === 0}
                onClick={() =>
                  exportRows(
                    dupRows.map((r) => ({
                      NormalizedBillNo: r.normalizedBillNumber,
                      Occurrences: r.occurrenceCount,
                      DistinctVendors: r.distinctVendorCount,
                      DistinctStores: r.distinctStoreCount,
                      Vendors: r.vendorNames.join(", "),
                      Stores: r.storeNames.join(", "),
                      BillNumbersEntered: r.billNumbersEntered.join(", "),
                      Statuses: r.statuses.join(", "),
                      ReviewFlag: r.reviewFlag,
                    })),
                    "DuplicateBills",
                    "duplicate_bill_check.xlsx",
                  )
                }
              >
                <Download className="mr-1.5 size-4" /> Export Excel
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3">Normalized Bill #</th>
                    <th className="py-2 pr-3 text-right">Count</th>
                    <th className="py-2 pr-3">Entered Values</th>
                    <th className="py-2 pr-3">Vendors</th>
                    <th className="py-2 pr-3">Stores</th>
                    <th className="py-2 pr-3">Statuses</th>
                    <th className="py-2">Flag</th>
                  </tr>
                </thead>
                <tbody>
                  {dupRows.map((r) => (
                    <tr key={r.normalizedBillNumber} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-semibold">{r.normalizedBillNumber}</td>
                      <td className="py-2 pr-3 text-right">{r.occurrenceCount}</td>
                      <td className="py-2 pr-3">{r.billNumbersEntered.join(" | ")}</td>
                      <td className="py-2 pr-3">{r.vendorNames.join(" | ")}</td>
                      <td className="py-2 pr-3">{r.storeNames.join(" | ")}</td>
                      <td className="py-2 pr-3">{r.statuses.join(" | ")}</td>
                      <td className="py-2">
                        <Badge variant="destructive" className="text-[10px]">
                          {r.reviewFlag}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                  {dupRows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-muted-foreground">
                        No duplicate vendor bill numbers detected.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
