import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  PackageCheck,
  Plus,
  RefreshCw,
  Trash2,
  XCircle,
} from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import {
  cancelGrn,
  createDraftGrn,
  deleteDraftGrn,
  fetchAllStockCatalog,
  fetchGrns,
  fetchNextGrnNumber,
  fetchStockMovements,
  fetchStoreStockItems,
  postGrn,
  resolveOrCreateStoreItem,
  type GrnHeaderRow,
  type StockMovementRow,
  type StoreStockOption,
} from "@/lib/grn-billing";
import { reloadStore, useStore } from "@/lib/store";
import { useStoreContext } from "@/lib/store-context";
import { money } from "@/lib/utils";

type DraftLine = {
  itemId: string;
  lotOrBatch: string;
  imeiText: string;
  qtyOrdered: string;
  qtyReceived: number;
  qtyAccepted: number;
  qtyRejected: number;
  unitCost: number;
};

type MultiStoreSplit = {
  selected: boolean;
  qtyReceived: number;
  qtyAccepted: number;
  qtyRejected: number;
  lotOrBatch: string;
  imeiText: string;
};

type MultiItemEntry = {
  itemId: string;
  unitCost: number;
  purchaseHint?: string;
  splits: Record<string, MultiStoreSplit>;
};

const defaultSplit = (): MultiStoreSplit => ({
  selected: false,
  qtyReceived: 1,
  qtyAccepted: 1,
  qtyRejected: 0,
  lotOrBatch: "",
  imeiText: "",
});

const emptyMultiItem = (storeIds: string[]): MultiItemEntry => {
  const splits: Record<string, MultiStoreSplit> = {};
  for (const id of storeIds) splits[id] = defaultSplit();
  return { itemId: "", unitCost: 0, splits };
};

const emptyLine = (): DraftLine => ({
  itemId: "",
  lotOrBatch: "",
  imeiText: "",
  qtyOrdered: "",
  qtyReceived: 1,
  qtyAccepted: 1,
  qtyRejected: 0,
  unitCost: 0,
});

function parseImeis(raw: string): string[] {
  return raw
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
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

export function GrnManager({ onChanged }: { onChanged?: () => void }) {
  const { vendors, purchaseHeaders, purchaseItems, purchaseImeis } = useStore();
  const { stores, currentStoreId, isAdmin } = useStoreContext();

  const defaultStoreId = currentStoreId ?? stores[0]?.id ?? "";
  const [formStoreId, setFormStoreId] = useState<string>(defaultStoreId);
  const [grnNumber, setGrnNumber] = useState<string>("");
  const [grnDate, setGrnDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [vendorId, setVendorId] = useState<string>("");
  const [selectedPurchaseId, setSelectedPurchaseId] = useState<string>("MANUAL");
  const [purchaseOrderId, setPurchaseOrderId] = useState<string>("");
  const [receivedBy, setReceivedBy] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [lines, setLines] = useState<DraftLine[]>([emptyLine()]);

  const [stockItems, setStockItems] = useState<StoreStockOption[]>([]);
  const [catalogItems, setCatalogItems] = useState<StoreStockOption[]>([]);
  const [distributionMode, setDistributionMode] = useState<"single" | "multi">("single");
  const [multiItems, setMultiItems] = useState<MultiItemEntry[]>([emptyMultiItem([])]);
  const [grns, setGrns] = useState<GrnHeaderRow[]>([]);
  const [movements, setMovements] = useState<StockMovementRow[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [expandedGrnId, setExpandedGrnId] = useState<string | null>(null);
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState<string>("");
  const [showMovements, setShowMovements] = useState<boolean>(false);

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

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [grnList, movList] = await Promise.all([
        fetchGrns(currentStoreId),
        fetchStockMovements(currentStoreId),
      ]);
      setGrns(grnList);
      setMovements(movList);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load GRNs");
    } finally {
      setLoading(false);
    }
  }, [currentStoreId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    fetchAllStockCatalog()
      .then(setCatalogItems)
      .catch(() => {});
  }, []);

  useEffect(() => {
    setMultiItems((prev) =>
      prev.map((item) => {
        const nextSplits: Record<string, MultiStoreSplit> = {};
        for (const s of stores) {
          nextSplits[s.id] = item.splits[s.id] ?? defaultSplit();
        }
        return { ...item, splits: nextSplits };
      }),
    );
  }, [stores]);

  useEffect(() => {
    if (!formStoreId) return;
    let active = true;
    Promise.all([fetchStoreStockItems(formStoreId), fetchNextGrnNumber(formStoreId)])
      .then(([items, nextNo]) => {
        if (!active) return;
        setStockItems(items);
        setGrnNumber((prev) => prev || nextNo);
      })
      .catch((err) => {
        if (active) toast.error(err instanceof Error ? err.message : "Failed to load store stock");
      });
    return () => {
      active = false;
    };
  }, [formStoreId]);

  async function refreshNextGrnNo(targetStoreId: string) {
    try {
      const nextNo = await fetchNextGrnNumber(targetStoreId);
      setGrnNumber(nextNo);
    } catch {
      // keep existing value
    }
  }

  async function handleSelectPurchaseHeader(phId: string) {
    setSelectedPurchaseId(phId);
    if (phId === "MANUAL") {
      setPurchaseOrderId("");
      return;
    }

    const ph = purchaseHeaders.find((p) => p.id === phId);
    if (!ph) return;

    setPurchaseOrderId(ph.id);

    const matchedVendor =
      vendors.find((v) => v.id === ph.vendorId) ??
      vendors.find((v) => v.vendorName.trim().toLowerCase() === ph.supplierName.trim().toLowerCase());
    if (matchedVendor) setVendorId(matchedVendor.id);

    setNotes(
      `From Purchase ${ph.purchaseNo}${ph.supplierInvoiceNo ? ` (Bill: ${ph.supplierInvoiceNo})` : ""}`,
    );

    const itemsForPurchase = purchaseItems.filter((pi) => pi.purchaseHeaderId === ph.id);
    if (itemsForPurchase.length === 0) {
      toast.info(`Selected ${ph.purchaseNo} (no line items found — add lines manually)`);
      return;
    }

    try {
      const targetStoreId = isAdmin && ph.storeId ? ph.storeId : formStoreId || stores[0]?.id || "";
      if (targetStoreId && targetStoreId !== formStoreId && isAdmin) {
        setFormStoreId(targetStoreId);
        await refreshNextGrnNo(targetStoreId);
      }

      const storeStock = targetStoreId ? await fetchStoreStockItems(targetStoreId) : stockItems;
      if (targetStoreId) setStockItems(storeStock);

      const singleLines: DraftLine[] = [];
      const multiEntries: MultiItemEntry[] = [];
      let latestCatalog = catalogItems;

      for (const pi of itemsForPurchase) {
        const imeis = purchaseImeis
          .filter((im) => im.purchaseItemId === pi.id)
          .map((im) => im.imei)
          .join(", ");

        let matchedStoreItem =
          storeStock.find((s) => s.code === pi.itemCode) ??
          storeStock.find((s) => s.name.trim().toLowerCase() === pi.itemName.trim().toLowerCase());

        if (!matchedStoreItem && targetStoreId) {
          const fallbackOpt: StoreStockOption = {
            id: "",
            code: pi.itemCode,
            name: pi.itemName,
            category: pi.category || "General",
            subCategory: pi.subCategory || "",
            brand: pi.brand || "",
            subBrand: "",
            model: pi.model || "",
            unit: pi.unit || "PCS",
            qty: 0,
            purchasePrice: pi.rate,
            sellingPrice: 0,
            storeId: "",
          };
          const createdId = await resolveOrCreateStoreItem(fallbackOpt, targetStoreId);
          matchedStoreItem = { ...fallbackOpt, id: createdId, storeId: targetStoreId };
        }

        if (matchedStoreItem) {
          singleLines.push({
            itemId: matchedStoreItem.id,
            lotOrBatch: pi.lotNo || "",
            imeiText: imeis,
            qtyOrdered: String(pi.qty),
            qtyReceived: pi.qty,
            qtyAccepted: pi.qty,
            qtyRejected: 0,
            unitCost: pi.rate,
          });
        }

        let catMatch =
          latestCatalog.find((c) => c.name.trim().toLowerCase() === pi.itemName.trim().toLowerCase()) ??
          latestCatalog.find((c) => c.code === pi.itemCode);
        if (!catMatch && matchedStoreItem) {
          catMatch = matchedStoreItem;
          latestCatalog = [...latestCatalog, matchedStoreItem];
        }

        const splits: Record<string, MultiStoreSplit> = {};
        for (const s of stores) {
          const isTarget = Boolean(ph.storeId && s.id === ph.storeId);
          splits[s.id] = isTarget
            ? {
                selected: true,
                qtyReceived: pi.qty,
                qtyAccepted: pi.qty,
                qtyRejected: 0,
                lotOrBatch: pi.lotNo || "",
                imeiText: imeis,
              }
            : defaultSplit();
        }

        multiEntries.push({
          itemId: catMatch?.id ?? "",
          unitCost: pi.rate,
          purchaseHint: `${ph.purchaseNo} · Qty: ${pi.qty}${pi.lotNo ? ` · Lot: ${pi.lotNo}` : ""}`,
          splits,
        });
      }

      if (latestCatalog !== catalogItems) setCatalogItems(latestCatalog);
      if (singleLines.length > 0) setLines(singleLines);
      if (multiEntries.length > 0) setMultiItems(multiEntries);

      toast.success(`Loaded ${itemsForPurchase.length} item(s) from ${ph.purchaseNo}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load items from purchase header");
    }
  }

  function updateLine(idx: number, patch: Partial<DraftLine>) {
    setLines((prev) =>
      prev.map((line, i) => {
        if (i !== idx) return line;
        const next = { ...line, ...patch };
        if ("qtyReceived" in patch && !("qtyAccepted" in patch) && !("qtyRejected" in patch)) {
          next.qtyAccepted = Math.max(0, next.qtyReceived);
          next.qtyRejected = 0;
        } else if ("qtyAccepted" in patch && !("qtyRejected" in patch)) {
          next.qtyRejected = Math.max(0, next.qtyReceived - next.qtyAccepted);
        }
        if ("itemId" in patch && patch.itemId) {
          const found = stockItems.find((s) => s.id === patch.itemId);
          if (found && (!("unitCost" in patch) || line.unitCost === 0)) {
            next.unitCost = found.purchasePrice;
          }
        }
        return next;
      }),
    );
  }

  const draftAcceptedTotal = useMemo(() => {
    if (distributionMode === "multi") {
      return multiItems.reduce((total, item) => {
        const itemSum = stores.reduce((sum, s) => {
          const sp = item.splits[s.id];
          if (!sp?.selected) return sum;
          return sum + sp.qtyAccepted * item.unitCost;
        }, 0);
        return total + itemSum;
      }, 0);
    }
    return lines.reduce((sum, l) => sum + l.qtyAccepted * l.unitCost, 0);
  }, [distributionMode, lines, stores, multiItems]);

  function updateMultiItem(idx: number, patch: Partial<MultiItemEntry>) {
    setMultiItems((prev) =>
      prev.map((entry, i) => (i === idx ? { ...entry, ...patch } : entry)),
    );
  }

  function updateMultiSplit(itemIdx: number, storeId: string, patch: Partial<MultiStoreSplit>) {
    setMultiItems((prev) =>
      prev.map((entry, i) => {
        if (i !== itemIdx) return entry;
        const cur = entry.splits[storeId] ?? defaultSplit();
        const next = { ...cur, ...patch };
        if ("qtyReceived" in patch && !("qtyAccepted" in patch) && !("qtyRejected" in patch)) {
          next.qtyAccepted = Math.max(0, next.qtyReceived);
          next.qtyRejected = 0;
        } else if ("qtyAccepted" in patch && !("qtyRejected" in patch)) {
          next.qtyRejected = Math.max(0, next.qtyReceived - next.qtyAccepted);
        }
        return {
          ...entry,
          splits: { ...entry.splits, [storeId]: next },
        };
      }),
    );
  }

  async function handleSaveMultiStore(postImmediately: boolean) {
    if (!vendorId) {
      toast.error("Please select a vendor");
      return;
    }
    if (multiItems.length === 0) {
      toast.error("Add at least one item");
      return;
    }

    const byStore = new Map<
      string,
      {
        storeName: string;
        lines: {
          sourceItem: StoreStockOption;
          unitCost: number;
          split: MultiStoreSplit;
        }[];
      }
    >();

    for (let idx = 0; idx < multiItems.length; idx++) {
      const entry = multiItems[idx]!;
      const sourceItem = catalogItems.find((i) => i.id === entry.itemId);
      if (!sourceItem) {
        toast.error(`Item ${idx + 1}: please select a product`);
        return;
      }
      if (entry.unitCost < 0) {
        toast.error(`Item ${idx + 1} (${sourceItem.name}): unit cost cannot be negative`);
        return;
      }

      const checkedForItem = stores
        .map((s) => ({ store: s, split: entry.splits[s.id] }))
        .filter((x) => x.split?.selected);

      if (checkedForItem.length === 0) {
        toast.error(`Item ${idx + 1} (${sourceItem.name}): select at least one destination store`);
        return;
      }

      for (const { store, split } of checkedForItem) {
        if (!split || split.qtyReceived <= 0) {
          toast.error(`${sourceItem.name} → ${store.name}: Qty Received must be > 0`);
          return;
        }
        if (split.qtyAccepted + split.qtyRejected !== split.qtyReceived) {
          toast.error(
            `${sourceItem.name} → ${store.name}: accepted (${split.qtyAccepted}) + rejected (${split.qtyRejected}) must equal received (${split.qtyReceived})`,
          );
          return;
        }

        const bucket = byStore.get(store.id) ?? { storeName: store.name, lines: [] };
        bucket.lines.push({ sourceItem, unitCost: entry.unitCost, split });
        byStore.set(store.id, bucket);
      }
    }

    if (byStore.size === 0) {
      toast.error("Select at least one destination store");
      return;
    }

    setSaving(true);
    try {
      const createdNumbers: string[] = [];
      let totalLineCount = 0;

      for (const [targetStoreId, group] of byStore.entries()) {
        const resolvedLines: {
          itemId: string;
          lotOrBatch: string | null;
          imeiList: string[];
          qtyOrdered: number | null;
          qtyReceived: number;
          qtyAccepted: number;
          qtyRejected: number;
          unitCost: number;
        }[] = [];

        for (const row of group.lines) {
          const targetItemId = await resolveOrCreateStoreItem(row.sourceItem, targetStoreId);
          resolvedLines.push({
            itemId: targetItemId,
            lotOrBatch: row.split.lotOrBatch || null,
            imeiList: parseImeis(row.split.imeiText),
            qtyOrdered: null,
            qtyReceived: row.split.qtyReceived,
            qtyAccepted: row.split.qtyAccepted,
            qtyRejected: row.split.qtyRejected,
            unitCost: row.unitCost,
          });
          totalLineCount += 1;
        }

        const nextNo = await fetchNextGrnNumber(targetStoreId);
        const grnId = await createDraftGrn({
          grnNumber: nextNo,
          grnDate,
          storeId: targetStoreId,
          vendorId,
          purchaseOrderId: purchaseOrderId.trim() || null,
          receivedBy,
          notes: notes
            ? `${notes} (Multi-store multi-item)`
            : `Multi-store GRN (${resolvedLines.length} items)`,
          lines: resolvedLines,
        });
        if (postImmediately) {
          await postGrn(grnId);
        }
        createdNumbers.push(`${group.storeName}: ${nextNo}`);
      }

      toast.success(
        postImmediately
          ? `Posted ${byStore.size} GRNs (${totalLineCount} lines) — ${createdNumbers.join(", ")}`
          : `Saved ${byStore.size} draft GRNs (${totalLineCount} lines) — ${createdNumbers.join(", ")}`,
      );
      setMultiItems([emptyMultiItem(stores.map((s) => s.id))]);
      setSelectedPurchaseId("MANUAL");
      setPurchaseOrderId("");
      await Promise.all([loadData(), reloadStore()]);
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to distribute GRNs across stores");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveDraft(postImmediately: boolean) {
    if (!formStoreId) {
      toast.error("Please select a store");
      return;
    }
    if (!vendorId) {
      toast.error("Please select a vendor");
      return;
    }
    if (!grnNumber.trim()) {
      toast.error("GRN number is required");
      return;
    }
    if (lines.length === 0) {
      toast.error("Add at least one GRN line");
      return;
    }

    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]!;
      if (!l.itemId) {
        toast.error(`Line ${i + 1}: select an item`);
        return;
      }
      if (l.qtyReceived < 0 || l.qtyAccepted < 0 || l.qtyRejected < 0) {
        toast.error(`Line ${i + 1}: quantities cannot be negative`);
        return;
      }
      if (l.qtyAccepted + l.qtyRejected !== l.qtyReceived) {
        toast.error(
          `Line ${i + 1}: accepted (${l.qtyAccepted}) + rejected (${l.qtyRejected}) must equal received (${l.qtyReceived})`,
        );
        return;
      }
      if (l.unitCost < 0) {
        toast.error(`Line ${i + 1}: unit cost cannot be negative`);
        return;
      }
    }

    setSaving(true);
    try {
      const grnId = await createDraftGrn({
        grnNumber,
        grnDate,
        storeId: formStoreId,
        vendorId,
        purchaseOrderId: purchaseOrderId.trim() || null,
        receivedBy,
        notes,
        lines: lines.map((l) => ({
          itemId: l.itemId,
          lotOrBatch: l.lotOrBatch || null,
          imeiList: parseImeis(l.imeiText),
          qtyOrdered: l.qtyOrdered.trim() ? Number(l.qtyOrdered) : null,
          qtyReceived: l.qtyReceived,
          qtyAccepted: l.qtyAccepted,
          qtyRejected: l.qtyRejected,
          unitCost: l.unitCost,
        })),
      });

      if (postImmediately) {
        await postGrn(grnId);
        toast.success(`GRN ${grnNumber} posted — stock movements & Inventory journal created`);
      } else {
        toast.success(`Draft GRN ${grnNumber} saved (stock unchanged)`);
      }

      setLines([emptyLine()]);
      setSelectedPurchaseId("MANUAL");
      setPurchaseOrderId("");
      setNotes("");
      await refreshNextGrnNo(formStoreId);
      await Promise.all([loadData(), reloadStore()]);
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save GRN");
    } finally {
      setSaving(false);
    }
  }

  async function handlePost(grn: GrnHeaderRow) {
    setBusyId(grn.id);
    try {
      await postGrn(grn.id);
      toast.success(`GRN ${grn.grnNumber} posted`);
      await Promise.all([loadData(), reloadStore()]);
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to post GRN");
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmCancel(grn: GrnHeaderRow) {
    setBusyId(grn.id);
    try {
      await cancelGrn(grn.id, cancelReason);
      toast.success(`GRN ${grn.grnNumber} cancelled with reversing stock & journal entries`);
      setCancelTargetId(null);
      setCancelReason("");
      await Promise.all([loadData(), reloadStore()]);
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to cancel GRN");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteDraft(grn: GrnHeaderRow) {
    setBusyId(grn.id);
    try {
      await deleteDraftGrn(grn.id);
      toast.success(`Draft GRN ${grn.grnNumber} deleted`);
      await loadData();
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete draft GRN");
    } finally {
      setBusyId(null);
    }
  }

  const filteredGrns = useMemo(
    () => (statusFilter === "all" ? grns : grns.filter((g) => g.status === statusFilter)),
    [grns, statusFilter],
  );

  return (
    <div className="space-y-6">
      <Card className="p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <PackageCheck className="size-5 text-primary" /> New Goods Received Note (GRN)
            </h2>
            <p className="text-xs text-muted-foreground">
              Save as draft without touching stock, or post to receive accepted qty into stock lots &amp; Inventory ledger.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-md border p-0.5 bg-muted/30">
              <Button
                type="button"
                size="sm"
                variant={distributionMode === "single" ? "default" : "ghost"}
                className="h-7 text-xs"
                onClick={() => setDistributionMode("single")}
              >
                Single Store
              </Button>
              <Button
                type="button"
                size="sm"
                variant={distributionMode === "multi" ? "default" : "ghost"}
                className="h-7 text-xs"
                onClick={() => setDistributionMode("multi")}
              >
                <Building2 className="mr-1 size-3.5" /> Multi-Store Distribution
              </Button>
            </div>
            <Badge variant="outline">Accepted Value: {money(draftAcceptedTotal)}</Badge>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {distributionMode === "single" ? (
            <>
              <div>
                <Label>Store *</Label>
                <Select
                  value={formStoreId}
                  onValueChange={(v) => {
                    setFormStoreId(v);
                    setLines([emptyLine()]);
                    refreshNextGrnNo(v);
                  }}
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
                <Label>GRN Number *</Label>
                <Input value={grnNumber} onChange={(e) => setGrnNumber(e.target.value)} placeholder="GRN-0001" />
              </div>
            </>
          ) : (
            <div className="sm:col-span-2">
              <Label>Multi-Store Mode</Label>
              <div className="flex min-h-9 items-center rounded-md border bg-muted/30 px-3 py-1.5 text-xs text-muted-foreground">
                Creates one GRN per checked store below (auto-generates GRN number per store &amp; posts stock directly to each store).
              </div>
            </div>
          )}

          <div>
            <Label>GRN Date *</Label>
            <Input type="date" value={grnDate} onChange={(e) => setGrnDate(e.target.value)} />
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
                    {v.vendorName} ({v.vendorCode})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>Received By</Label>
            <Input
              value={receivedBy}
              onChange={(e) => setReceivedBy(e.target.value)}
              placeholder="Staff name"
            />
          </div>

          <div>
            <Label>Purchase Bill / PO (Auto-Fill or Manual)</Label>
            <Select value={selectedPurchaseId} onValueChange={handleSelectPurchaseHeader}>
              <SelectTrigger>
                <SelectValue placeholder="Select Purchase Header or Manual" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="MANUAL">Manual Entry / None</SelectItem>
                {purchaseHeaders.map((ph) => (
                  <SelectItem key={ph.id} value={ph.id}>
                    {ph.purchaseNo}
                    {ph.supplierInvoiceNo ? ` (Bill: ${ph.supplierInvoiceNo})` : ""} — {ph.supplierName} ({ph.date})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              className="mt-1.5 h-8 text-xs"
              value={purchaseOrderId}
              onChange={(e) => {
                setPurchaseOrderId(e.target.value);
                if (selectedPurchaseId !== "MANUAL") setSelectedPurchaseId("MANUAL");
              }}
              placeholder="Optional PO / Purchase Header UUID (auto-filled when selected)"
            />
          </div>
        </div>

        <div className="mt-4">
          <Label>Notes</Label>
          <Textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Inspection or delivery remarks..."
          />
        </div>

        {distributionMode === "single" ? (
          <>
            <div className="mt-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">GRN Line Items</h3>
                <Button type="button" variant="outline" size="sm" onClick={() => setLines((p) => [...p, emptyLine()])}>
                  <Plus className="mr-1 size-4" /> Add Line
                </Button>
              </div>

          {lines.map((line, idx) => {
            const balanced = line.qtyAccepted + line.qtyRejected === line.qtyReceived;
            return (
              <div key={idx} className="rounded-lg border p-3 space-y-3 bg-muted/20">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
                  <div className="lg:col-span-2">
                    <Label className="text-xs">Item *</Label>
                    <Select value={line.itemId} onValueChange={(v) => updateLine(idx, { itemId: v })}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select item in store" />
                      </SelectTrigger>
                      <SelectContent>
                        {stockItems.map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            [{item.code}] {item.name} (Stock: {item.qty})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label className="text-xs">Qty Ordered</Label>
                    <Input
                      type="number"
                      min={0}
                      value={line.qtyOrdered}
                      onChange={(e) => updateLine(idx, { qtyOrdered: e.target.value })}
                      placeholder="Optional"
                    />
                  </div>

                  <div>
                    <Label className="text-xs">Qty Received *</Label>
                    <Input
                      type="number"
                      min={0}
                      value={line.qtyReceived}
                      onChange={(e) => updateLine(idx, { qtyReceived: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>

                  <div>
                    <Label className="text-xs">Qty Accepted *</Label>
                    <Input
                      type="number"
                      min={0}
                      value={line.qtyAccepted}
                      onChange={(e) => updateLine(idx, { qtyAccepted: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>

                  <div>
                    <Label className="text-xs">Qty Rejected *</Label>
                    <Input
                      type="number"
                      min={0}
                      value={line.qtyRejected}
                      onChange={(e) => updateLine(idx, { qtyRejected: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 items-end">
                  <div>
                    <Label className="text-xs">Unit Cost *</Label>
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      value={line.unitCost}
                      onChange={(e) => updateLine(idx, { unitCost: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>

                  <div>
                    <Label className="text-xs">Lot / Batch (Optional)</Label>
                    <Input
                      value={line.lotOrBatch}
                      onChange={(e) => updateLine(idx, { lotOrBatch: e.target.value })}
                      placeholder="Auto-generated if blank"
                    />
                  </div>

                  <div>
                    <Label className="text-xs">IMEI List (comma or newline separated)</Label>
                    <Input
                      value={line.imeiText}
                      onChange={(e) => updateLine(idx, { imeiText: e.target.value })}
                      placeholder="Optional 15-digit IMEIs"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-medium ${balanced ? "text-muted-foreground" : "text-destructive"}`}>
                      {balanced
                        ? `Accepted: ${money(line.qtyAccepted * line.unitCost)}`
                        : "Accepted + Rejected != Received"}
                    </span>
                    {lines.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setLines((p) => p.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
            </div>

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" disabled={saving} onClick={() => handleSaveDraft(false)}>
                Save Draft GRN
              </Button>
              <Button type="button" disabled={saving} onClick={() => handleSaveDraft(true)}>
                <CheckCircle2 className="mr-1.5 size-4" /> Save &amp; Post GRN
              </Button>
            </div>
          </>
        ) : (
          <div className="mt-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">Items &amp; Multi-Store Distribution ({multiItems.length})</h3>
                <p className="text-xs text-muted-foreground">
                  Add multiple items and select which stores receive each item. One GRN per store is created with all its items.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setMultiItems((prev) => [...prev, emptyMultiItem(stores.map((s) => s.id))])}
              >
                <Plus className="mr-1 size-4" /> Add Item
              </Button>
            </div>

            {multiItems.map((entry, itemIdx) => (
              <div key={itemIdx} className="rounded-lg border p-3 space-y-3 bg-muted/15">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 items-end">
                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between gap-2">
                      <Label className="text-xs">Item #{itemIdx + 1} *</Label>
                      {entry.purchaseHint && (
                        <Badge variant="secondary" className="text-[10px]">
                          {entry.purchaseHint}
                        </Badge>
                      )}
                    </div>
                    <Select
                      value={entry.itemId}
                      onValueChange={(v) => {
                        const found = catalogItems.find((i) => i.id === v);
                        updateMultiItem(itemIdx, {
                          itemId: v,
                          unitCost: found ? found.purchasePrice : entry.unitCost,
                        });
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select product" />
                      </SelectTrigger>
                      <SelectContent>
                        {catalogItems.map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            [{item.code}] {item.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs">Unit Cost *</Label>
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      value={entry.unitCost}
                      onChange={(e) =>
                        updateMultiItem(itemIdx, { unitCost: Math.max(0, Number(e.target.value) || 0) })
                      }
                    />
                  </div>
                  <div className="flex items-center justify-end">
                    {multiItems.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setMultiItems((prev) => prev.filter((_, i) => i !== itemIdx))}
                      >
                        <Trash2 className="mr-1 size-4 text-destructive" /> Remove Item
                      </Button>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto rounded-md border bg-background">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/40">
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="p-2 w-10">Send</th>
                        <th className="p-2">Store</th>
                        <th className="p-2 text-right w-24">Received</th>
                        <th className="p-2 text-right w-24">Accepted</th>
                        <th className="p-2 text-right w-24">Rejected</th>
                        <th className="p-2 w-36">Lot / Batch</th>
                        <th className="p-2 w-48">IMEIs (Optional)</th>
                        <th className="p-2 text-right">Accepted Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stores.map((s) => {
                        const sp = entry.splits[s.id] ?? defaultSplit();
                        const ok = sp.qtyAccepted + sp.qtyRejected === sp.qtyReceived;
                        return (
                          <tr key={s.id} className="border-b last:border-0">
                            <td className="p-2">
                              <Checkbox
                                checked={sp.selected}
                                onCheckedChange={(checked) =>
                                  updateMultiSplit(itemIdx, s.id, { selected: Boolean(checked) })
                                }
                              />
                            </td>
                            <td className="p-2 font-medium">{s.name}</td>
                            <td className="p-2">
                              <Input
                                type="number"
                                min={0}
                                className="h-8 text-right"
                                value={sp.qtyReceived}
                                onChange={(e) =>
                                  updateMultiSplit(itemIdx, s.id, {
                                    qtyReceived: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                              />
                            </td>
                            <td className="p-2">
                              <Input
                                type="number"
                                min={0}
                                className="h-8 text-right"
                                value={sp.qtyAccepted}
                                onChange={(e) =>
                                  updateMultiSplit(itemIdx, s.id, {
                                    qtyAccepted: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                              />
                            </td>
                            <td className="p-2">
                              <Input
                                type="number"
                                min={0}
                                className="h-8 text-right"
                                value={sp.qtyRejected}
                                onChange={(e) =>
                                  updateMultiSplit(itemIdx, s.id, {
                                    qtyRejected: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                              />
                            </td>
                            <td className="p-2">
                              <Input
                                className="h-8"
                                placeholder="Auto"
                                value={sp.lotOrBatch}
                                onChange={(e) =>
                                  updateMultiSplit(itemIdx, s.id, { lotOrBatch: e.target.value })
                                }
                              />
                            </td>
                            <td className="p-2">
                              <Input
                                className="h-8"
                                placeholder="Comma separated"
                                value={sp.imeiText}
                                onChange={(e) =>
                                  updateMultiSplit(itemIdx, s.id, { imeiText: e.target.value })
                                }
                              />
                            </td>
                            <td className={`p-2 text-right font-medium ${ok ? "" : "text-destructive"}`}>
                              {ok ? money(sp.qtyAccepted * entry.unitCost) : "Mismatch"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}

            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" disabled={saving} onClick={() => handleSaveMultiStore(false)}>
                Save Draft GRNs for Selected Stores
              </Button>
              <Button type="button" disabled={saving} onClick={() => handleSaveMultiStore(true)}>
                <CheckCircle2 className="mr-1.5 size-4" /> Save &amp; Post to Selected Stores
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Card className="p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold">GRN Register ({filteredGrns.length})</h3>
            <Button variant="ghost" size="sm" onClick={loadData} disabled={loading} aria-label="Refresh GRN register">
              <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
            <Button variant={showMovements ? "default" : "outline"} size="sm" onClick={() => setShowMovements((v) => !v)}>
              {showMovements ? "Hide Stock Movements" : `Stock Movements (${movements.length})`}
            </Button>
          </div>
        </div>

        {filteredGrns.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">No GRNs found for the selected filter.</p>
        ) : (
          <div className="space-y-3">
            {filteredGrns.map((grn) => {
              const expanded = expandedGrnId === grn.id;
              const acceptedVal = grn.lines.reduce((s, l) => s + l.qtyAccepted * l.unitCost, 0);
              return (
                <div key={grn.id} className="rounded-lg border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{grn.grnNumber}</span>
                        <StatusBadge status={grn.status} />
                        <span className="text-xs text-muted-foreground">{grn.grnDate}</span>
                        <span className="text-xs font-medium">{grn.storeName}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Vendor: <span className="text-foreground font-medium">{grn.vendorName}</span>
                        {" · "}Lines: {grn.lines.length}
                        {" · "}Accepted Value: <span className="font-medium text-foreground">{money(acceptedVal)}</span>
                        {grn.receivedBy ? ` · Received by: ${grn.receivedBy}` : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {grn.status === "draft" && (
                        <>
                          <Button size="sm" disabled={busyId === grn.id} onClick={() => handlePost(grn)}>
                            <CheckCircle2 className="mr-1 size-3.5" /> Post GRN
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyId === grn.id}
                            onClick={() => handleDeleteDraft(grn)}
                          >
                            <Trash2 className="mr-1 size-3.5" /> Delete Draft
                          </Button>
                        </>
                      )}
                      {grn.status === "posted" && (
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={busyId === grn.id}
                          onClick={() => {
                            setCancelTargetId(grn.id);
                            setCancelReason("");
                          }}
                        >
                          <XCircle className="mr-1 size-3.5" /> Cancel GRN
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={expanded ? `Collapse ${grn.grnNumber}` : `Expand ${grn.grnNumber}`}
                        onClick={() => setExpandedGrnId(expanded ? null : grn.id)}
                      >
                        {expanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                      </Button>
                    </div>
                  </div>

                  {cancelTargetId === grn.id && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-2.5">
                      <Input
                        className="flex-1 min-w-[200px]"
                        placeholder="Cancellation reason (creates reversing stock & journal entries)"
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                      />
                      <Button size="sm" variant="destructive" disabled={busyId === grn.id} onClick={() => handleConfirmCancel(grn)}>
                        Confirm Cancel
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setCancelTargetId(null)}>
                        Dismiss
                      </Button>
                    </div>
                  )}

                  {expanded && (
                    <div className="mt-3 overflow-x-auto border-t pt-3">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b text-left text-muted-foreground">
                            <th className="py-1.5 pr-3">Item</th>
                            <th className="py-1.5 pr-3">Batch/Lot</th>
                            <th className="py-1.5 pr-3 text-right">Ordered</th>
                            <th className="py-1.5 pr-3 text-right">Received</th>
                            <th className="py-1.5 pr-3 text-right">Accepted</th>
                            <th className="py-1.5 pr-3 text-right">Rejected</th>
                            <th className="py-1.5 pr-3 text-right">Unit Cost</th>
                            <th className="py-1.5 text-right">Accepted Value</th>
                          </tr>
                        </thead>
                        <tbody>
                          {grn.lines.map((l) => (
                            <tr key={l.id} className="border-b last:border-0">
                              <td className="py-1.5 pr-3">
                                [{l.itemCode}] {l.itemName}
                                {l.imeiList && l.imeiList.length > 0 && (
                                  <div className="text-[11px] text-muted-foreground">
                                    IMEIs: {l.imeiList.join(", ")}
                                  </div>
                                )}
                              </td>
                              <td className="py-1.5 pr-3">{l.lotOrBatch || "—"}</td>
                              <td className="py-1.5 pr-3 text-right">{l.qtyOrdered ?? "—"}</td>
                              <td className="py-1.5 pr-3 text-right">{l.qtyReceived}</td>
                              <td className="py-1.5 pr-3 text-right font-medium text-green-700">{l.qtyAccepted}</td>
                              <td className="py-1.5 pr-3 text-right text-amber-700">{l.qtyRejected}</td>
                              <td className="py-1.5 pr-3 text-right">{money(l.unitCost)}</td>
                              <td className="py-1.5 text-right font-medium">{money(l.qtyAccepted * l.unitCost)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {showMovements && (
        <Card className="p-4 sm:p-6">
          <h3 className="mb-3 text-base font-semibold">Stock Movement Ledger (Immutable)</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Store</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Source</th>
                  <th className="py-2 pr-3">Item</th>
                  <th className="py-2 pr-3">Lot No</th>
                  <th className="py-2 pr-3 text-right">Signed Qty</th>
                  <th className="py-2 pr-3 text-right">Unit Cost</th>
                  <th className="py-2 text-right">Total Cost</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((m) => (
                  <tr key={m.id} className="border-b last:border-0">
                    <td className="py-1.5 pr-3">{m.movementDate}</td>
                    <td className="py-1.5 pr-3">{m.storeName}</td>
                    <td className="py-1.5 pr-3">
                      <Badge variant={m.movementType === "IN" ? "default" : "destructive"} className="text-[10px]">
                        {m.movementType}
                      </Badge>
                    </td>
                    <td className="py-1.5 pr-3">{m.sourceType}</td>
                    <td className="py-1.5 pr-3">
                      [{m.itemCode}] {m.itemName}
                    </td>
                    <td className="py-1.5 pr-3">{m.lotNo || "—"}</td>
                    <td className="py-1.5 pr-3 text-right font-medium">
                      {m.signedQty > 0 ? `+${m.signedQty}` : m.signedQty}
                    </td>
                    <td className="py-1.5 pr-3 text-right">{money(m.unitCost)}</td>
                    <td className="py-1.5 text-right">{money(m.totalCost)}</td>
                  </tr>
                ))}
                {movements.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-4 text-center text-muted-foreground">
                      No stock movements recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
