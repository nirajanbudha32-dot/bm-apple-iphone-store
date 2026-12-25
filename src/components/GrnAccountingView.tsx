import { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, Download, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  fetchChartOfAccounts,
  fetchJournalEntries,
  type ChartOfAccountRow,
  type JournalEntryRow,
} from "@/lib/grn-billing";
import { exportRows } from "@/lib/excel";
import { useStoreContext } from "@/lib/store-context";
import { money } from "@/lib/utils";

export function GrnAccountingView({ refreshKey }: { refreshKey?: number }) {
  const { currentStoreId } = useStoreContext();
  const [accounts, setAccounts] = useState<ChartOfAccountRow[]>([]);
  const [entries, setEntries] = useState<JournalEntryRow[]>([]);
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [loading, setLoading] = useState<boolean>(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [coa, je] = await Promise.all([
        fetchChartOfAccounts(),
        fetchJournalEntries(currentStoreId),
      ]);
      setAccounts(coa);
      setEntries(je);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load accounting ledger");
    } finally {
      setLoading(false);
    }
  }, [currentStoreId]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const accountBalances = useMemo(() => {
    const totals = new Map<string, { debit: number; credit: number }>();
    for (const je of entries) {
      for (const l of je.lines) {
        const cur = totals.get(l.accountId) ?? { debit: 0, credit: 0 };
        cur.debit += l.debit;
        cur.credit += l.credit;
        totals.set(l.accountId, cur);
      }
    }
    return accounts.map((a) => {
      const t = totals.get(a.id) ?? { debit: 0, credit: 0 };
      const net = a.normalBalance === "DEBIT" ? t.debit - t.credit : t.credit - t.debit;
      return { ...a, totalDebit: t.debit, totalCredit: t.credit, balance: net };
    });
  }, [accounts, entries]);

  const filteredEntries = useMemo(
    () => (sourceFilter === "all" ? entries : entries.filter((e) => e.sourceType === sourceFilter)),
    [entries, sourceFilter],
  );

  function handleExportJournals() {
    const rows = filteredEntries.flatMap((je) =>
      je.lines.map((jl) => ({
        EntryNumber: je.entryNumber,
        EntryDate: je.entryDate,
        Store: je.storeName,
        SourceType: je.sourceType,
        SourceDocumentId: je.grnId ?? je.purchaseBillId ?? "",
        AccountCode: jl.accountCode,
        AccountName: jl.accountName,
        Debit: jl.debit,
        Credit: jl.credit,
        LineDescription: jl.description,
      })),
    );
    exportRows(rows, "JournalEntries", "grn_vat_journal_entries.xlsx");
  }

  return (
    <div className="space-y-6">
      <Card className="p-4 sm:p-6">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <BookOpen className="size-5 text-primary" /> Chart of Accounts (GRN &amp; VAT Module)
            </h2>
            <p className="text-xs text-muted-foreground">
              Live balances across Inventory, GRN Received Not Invoiced, VAT Input Recoverable, Purchase Price Variance, and Vendor Payable.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={load} disabled={loading} aria-label="Refresh chart of accounts and journals">
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-2 pr-3">Code</th>
                <th className="py-2 pr-3">Account Name</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">Normal</th>
                <th className="py-2 pr-3 text-right">Total Debit</th>
                <th className="py-2 pr-3 text-right">Total Credit</th>
                <th className="py-2 text-right">Net Balance</th>
              </tr>
            </thead>
            <tbody>
              {accountBalances.map((a) => (
                <tr key={a.id} className="border-b last:border-0">
                  <td className="py-2 pr-3 font-mono">{a.accountCode}</td>
                  <td className="py-2 pr-3 font-medium">{a.accountName}</td>
                  <td className="py-2 pr-3">
                    <Badge variant="outline" className="text-[10px]">
                      {a.accountType}
                    </Badge>
                  </td>
                  <td className="py-2 pr-3">{a.normalBalance}</td>
                  <td className="py-2 pr-3 text-right">{money(a.totalDebit)}</td>
                  <td className="py-2 pr-3 text-right">{money(a.totalCredit)}</td>
                  <td className="py-2 text-right font-semibold">{money(a.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold">Journal Entries ({filteredEntries.length})</h3>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={sourceFilter} onValueChange={setSourceFilter}>
              <SelectTrigger className="w-[190px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Source Types</SelectItem>
                <SelectItem value="GRN">GRN</SelectItem>
                <SelectItem value="GRN_CANCEL">GRN_CANCEL</SelectItem>
                <SelectItem value="PURCHASE_BILL">PURCHASE_BILL</SelectItem>
                <SelectItem value="PURCHASE_BILL_CANCEL">PURCHASE_BILL_CANCEL</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" onClick={handleExportJournals} disabled={filteredEntries.length === 0}>
              <Download className="mr-1.5 size-4" /> Export Excel
            </Button>
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">No journal entries posted yet.</p>
        ) : (
          <div className="space-y-3">
            {filteredEntries.map((je) => {
              const totalDr = je.lines.reduce((s, l) => s + l.debit, 0);
              const totalCr = je.lines.reduce((s, l) => s + l.credit, 0);
              const isCancel = je.sourceType.endsWith("_CANCEL");
              return (
                <div key={je.id} className="rounded-lg border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold">{je.entryNumber}</span>
                      <Badge variant={isCancel ? "destructive" : "default"} className="text-[10px]">
                        {je.sourceType}
                      </Badge>
                      <span className="text-xs text-muted-foreground">{je.entryDate}</span>
                      <span className="text-xs font-medium">{je.storeName}</span>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      Dr {money(totalDr)} / Cr {money(totalCr)}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mb-2">{je.description}</p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b text-left text-muted-foreground">
                          <th className="py-1 pr-3">Account</th>
                          <th className="py-1 pr-3">Description</th>
                          <th className="py-1 pr-3 text-right">Debit</th>
                          <th className="py-1 text-right">Credit</th>
                        </tr>
                      </thead>
                      <tbody>
                        {je.lines.map((jl) => (
                          <tr key={jl.id} className="border-b last:border-0">
                            <td className="py-1 pr-3 font-medium">
                              {jl.accountCode} — {jl.accountName}
                            </td>
                            <td className="py-1 pr-3 text-muted-foreground">{jl.description}</td>
                            <td className="py-1 pr-3 text-right">{jl.debit > 0 ? money(jl.debit) : "—"}</td>
                            <td className="py-1 text-right">{jl.credit > 0 ? money(jl.credit) : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
