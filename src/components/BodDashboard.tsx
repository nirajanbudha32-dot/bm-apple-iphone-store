import { useMemo, useState, useEffect } from "react";
import {
  LayoutDashboard,
  TrendingUp,
  TrendingDown,
  ShoppingBag,
  PackagePlus,
  DollarSign,
  BarChart3,
  PieChart as PieChartIcon,
  Building2,
  Download,
  Search,
  Filter,
  Boxes,
  Users,
  AlertTriangle,
  Truck,
  RotateCcw,
  Wallet,
  CreditCard,
  Banknote,
  Clock,
  Target,
  ArrowUpRight,
  ArrowDownRight,
  Store,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  ComposedChart,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { useStore, LOCATION_LABELS, WAREHOUSE_ID, getVendorBalance } from "@/lib/store";
import { useStoreContext } from "@/lib/store-context";
import { money } from "@/lib/utils";
import { exportRows } from "@/lib/excel";

const STORE_COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#06b6d4", "#f43f5e"];
const PIE_COLORS = [
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#06b6d4",
  "#f43f5e",
  "#84cc16",
  "#fb923c",
];
export function cleanDate(d: string | null | undefined): string {
  if (!d) return "";
  return d.trim().slice(0, 10);
}

export function getLocalDateStr(d = new Date()): string {
  try {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

const fmt = (d: string) => cleanDate(d);
const today = () => getLocalDateStr();

export function formatShortDate(d: string): string {
  const cd = cleanDate(d);
  if (!cd) return "";
  const parts = cd.split("-");
  if (parts.length < 3) return cd;
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const mIndex = parseInt(parts[1] ?? "1", 10) - 1;
  const day = parseInt(parts[2] ?? "1", 10);
  return `${monthNames[mIndex] || parts[1]} ${day}`;
}
const shortMonth = formatShortDate;

const ACCENT_MAP: Record<string, string> = {
  blue: "#3b82f6",
  green: "#10b981",
  orange: "#f59e0b",
  purple: "#8b5cf6",
  red: "#f43f5e",
  cyan: "#06b6d4",
  violet: "#8b5cf6",
  emerald: "#10b981",
  amber: "#f59e0b",
  rose: "#f43f5e",
};

function Kpi({
  label,
  value,
  sub,
  icon: Icon,
  trend,
  color,
}: {
  label: string;
  value: string;
  sub?: string;
  icon?: any;
  trend?: "up" | "down";
  color?: string;
}) {
  const accent = color ? ACCENT_MAP[color] || "#3b82f6" : undefined;
  const isLoading = value === "0.00" || value === "0";
  return (
    <Card
      className={`relative overflow-hidden p-3 sm:p-4 rounded-xl border-0 shadow-sm hover:shadow-md transition-all duration-200 bg-gradient-to-br from-white to-slate-50 dark:from-slate-900 dark:to-slate-800`}
    >
      {accent && (
        <div
          className="absolute left-0 top-0 bottom-0 w-[3px] rounded-l-xl"
          style={{ backgroundColor: accent }}
        />
      )}
      {trend && (
        <div
          className={`absolute top-2.5 right-2.5 flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${trend === "up" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400" : "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400"}`}
        >
          {trend === "up" ? (
            <ArrowUpRight className="size-3" />
          ) : (
            <ArrowDownRight className="size-3" />
          )}
        </div>
      )}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            {label}
          </p>
          <p
            className={`mt-1 text-lg sm:text-[22px] font-bold leading-tight tracking-tight ${isLoading ? "animate-pulse" : ""}`}
          >
            {value}
          </p>
          {sub && <p className="mt-0.5 text-[11px] text-muted-foreground truncate">{sub}</p>}
        </div>
        {Icon && (
          <div
            className="shrink-0 rounded-full p-2"
            style={{ backgroundColor: accent ? `${accent}15` : "hsl(var(--muted))" }}
          >
            <Icon className="size-4" style={{ color: accent || "hsl(var(--muted-foreground))" }} />
          </div>
        )}
      </div>
    </Card>
  );
}

function ChartCard({
  title,
  children,
  className = "",
  chartColor,
}: {
  title: string;
  children: any;
  className?: string;
  chartColor?: string;
}) {
  return (
    <Card className={`p-3 sm:p-4 rounded-xl border border-border/40 ${className}`}>
      <div className="flex items-center gap-2 mb-3">
        {chartColor && (
          <span
            className="inline-block size-1 rounded-full shrink-0"
            style={{ backgroundColor: chartColor }}
          />
        )}
        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground sm:text-xs">
          {title}
        </p>
      </div>
      {children}
    </Card>
  );
}

function CustomTooltip({ active, payload, label, formatter }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-900 text-white rounded-lg px-3 py-2 shadow-xl text-xs">
      <p className="font-medium mb-1">{label}</p>
      {payload.map((p: any, i: number) => (
        <p key={i} style={{ color: p.color }} className="flex items-center gap-1.5">
          <span
            className="inline-block size-1.5 rounded-full"
            style={{ backgroundColor: p.color }}
          />
          {p.name}: {formatter ? formatter(p.value) : p.value}
        </p>
      ))}
    </div>
  );
}

function DateFilter({
  from,
  to,
  onFrom,
  onTo,
  q,
  onQ,
  placeholder,
}: {
  from: string;
  to: string;
  onFrom: (v: string) => void;
  onTo: (v: string) => void;
  q: string;
  onQ: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="grid gap-3 grid-cols-1 sm:grid-cols-4">
      <div>
        <Label className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
          From
        </Label>
        <Input
          type="date"
          value={from}
          onChange={(e) => onFrom(e.target.value)}
          className="h-9 rounded-lg text-xs"
        />
      </div>
      <div>
        <Label className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
          To
        </Label>
        <Input
          type="date"
          value={to}
          onChange={(e) => onTo(e.target.value)}
          className="h-9 rounded-lg text-xs"
        />
      </div>
      <div>
        <Label className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
          Search
        </Label>
        <Input
          value={q}
          onChange={(e) => onQ(e.target.value)}
          placeholder={placeholder || "Search..."}
          className="h-9 rounded-lg text-xs"
        />
      </div>
      <div className="flex items-end">
        <Filter className="mr-1 size-3.5 text-muted-foreground" />
        <span className="text-[10px] text-muted-foreground">Filter active</span>
      </div>
    </div>
  );
}

function ExportBtn({ onExport, label }: { onExport: () => void; label?: string }) {
  return (
    <Button variant="outline" onClick={onExport} className="h-9 text-xs rounded-lg">
      <Download className="mr-1 size-3.5" /> {label || "Export Excel"}
    </Button>
  );
}

const NoData = ({ msg }: { msg?: string }) => (
  <p className="py-8 text-center text-xs text-muted-foreground">{msg || "No data available."}</p>
);

const DataTable = ({
  children,
  className = "",
  minWidth = "min-w-[600px] sm:min-w-[800px]",
}: {
  children: any;
  className?: string;
  minWidth?: string;
}) => (
  <Card className={`overflow-hidden p-0 rounded-xl border border-border/50 shadow-sm ${className}`}>
    <div className="max-h-[50vh] sm:max-h-[60vh] overflow-auto">
      <table className={`w-full ${minWidth} text-[11px] sm:text-xs`}>
        {children}
      </table>
    </div>
  </Card>
);

const Th = ({ children, className = "" }: { children: any; className?: string }) => (
  <th
    className={`p-2 sm:p-2.5 bg-slate-50 dark:bg-slate-800/80 text-[10px] uppercase tracking-wider font-semibold text-muted-foreground sticky top-0 z-10 ${className}`}
  >
    {children}
  </th>
);
const ThR = ({ children, className = "" }: { children: any; className?: string }) => (
  <th
    className={`p-2 sm:p-2.5 bg-slate-50 dark:bg-slate-800/80 text-[10px] uppercase tracking-wider font-semibold text-muted-foreground text-right sticky top-0 z-10 ${className}`}
  >
    {children}
  </th>
);
const Td = ({
  children,
  className = "",
  colSpan,
}: {
  children: any;
  className?: string;
  colSpan?: number;
}) => (
  <td className={`p-2 sm:p-2.5 ${className}`} colSpan={colSpan}>
    {children}
  </td>
);
const TdR = ({ children, className = "" }: { children: any; className?: string }) => (
  <td className={`p-2 sm:p-2.5 text-right ${className}`}>{children}</td>
);

export function BodDashboard() {
  const {
    stock,
    sales,
    salesHeaders,
    stockLots,
    saleAllocations,
    purchaseHeaders,
    purchaseItems,
    salesReturns,
    vendors,
    vendorTransactions,
    vendorPayments,
    purchaseReturns,
  } = useStore();
  const { currentStoreId } = useStoreContext();
  const [subTab, setSubTab] = useState("overview");
  const [filterStoreId, setFilterStoreId] = useState<string>("__all__");
  const storeLabel = currentStoreId ? LOCATION_LABELS[currentStoreId] || "Store" : "All Stores";
  const activeFilter = filterStoreId === "__all__" ? null : filterStoreId;
  const filterLabel = activeFilter ? LOCATION_LABELS[activeFilter] || "Store" : "All Stores";

  const [currentTime, setCurrentTime] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const formattedDate = currentTime.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const formattedTime = currentTime.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const stores = useMemo(
    () => Object.entries(LOCATION_LABELS).filter(([id]) => id !== WAREHOUSE_ID),
    [],
  );

  const fStock = useMemo(
    () => (activeFilter ? stock.filter((s: any) => s.storeId === activeFilter) : stock),
    [stock, activeFilter],
  );
  const fSales = useMemo(
    () => (activeFilter ? sales.filter((s: any) => s.storeId === activeFilter) : sales),
    [sales, activeFilter],
  );
  const fSalesHeaders = useMemo(
    () =>
      activeFilter
        ? salesHeaders.filter((h: any) => h.storeId === activeFilter)
        : salesHeaders,
    [salesHeaders, activeFilter],
  );
  const fStockLots = useMemo(
    () => (activeFilter ? stockLots.filter((l: any) => l.storeId === activeFilter) : stockLots),
    [stockLots, activeFilter],
  );
  const fSaleAllocations = useMemo(
    () =>
      activeFilter
        ? saleAllocations.filter((a: any) => a.storeId === activeFilter)
        : saleAllocations,
    [saleAllocations, activeFilter],
  );
  const fPurchaseHeaders = useMemo(
    () =>
      activeFilter
        ? purchaseHeaders.filter((p: any) => p.storeId === activeFilter)
        : purchaseHeaders,
    [purchaseHeaders, activeFilter],
  );
  const fPurchaseItems = useMemo(
    () =>
      activeFilter ? purchaseItems.filter((p: any) => p.storeId === activeFilter) : purchaseItems,
    [purchaseItems, activeFilter],
  );
  const fSalesReturns = useMemo(
    () =>
      activeFilter ? salesReturns.filter((r: any) => r.storeId === activeFilter) : salesReturns,
    [salesReturns, activeFilter],
  );
  const fVendors = useMemo(
    () => (activeFilter ? vendors.filter((v: any) => v.storeId === activeFilter) : vendors),
    [vendors, activeFilter],
  );
  const fVendorTransactions = useMemo(
    () =>
      activeFilter
        ? vendorTransactions.filter((t: any) => t.storeId === activeFilter)
        : vendorTransactions,
    [vendorTransactions, activeFilter],
  );
  const fVendorPayments = useMemo(
    () =>
      activeFilter ? vendorPayments.filter((p: any) => p.storeId === activeFilter) : vendorPayments,
    [vendorPayments, activeFilter],
  );
  const fPurchaseReturns = useMemo(
    () =>
      activeFilter
        ? purchaseReturns.filter((r: any) => r.storeId === activeFilter)
        : purchaseReturns,
    [purchaseReturns, activeFilter],
  );

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-gradient-to-r from-slate-900 to-slate-700 dark:from-slate-950 dark:to-slate-800 px-5 py-4 sm:px-6 sm:py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-semibold text-white tracking-tight">
            Board of Directors Dashboard
          </h1>
          <div className="mt-2 flex items-center gap-2">
            <Store className="size-3.5 text-white/60" />
            <Select value={filterStoreId} onValueChange={setFilterStoreId}>
              <SelectTrigger className="h-8 w-full sm:w-[200px] text-xs border-white/30 text-white bg-transparent hover:bg-white/10 focus:ring-white/30 [&>span]:text-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All Stores</SelectItem>
                {stores.map(([id, name]) => (
                  <SelectItem key={id} value={id}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="text-right shrink-0">
          <p className="text-white/70 text-sm">{formattedDate}</p>
          <p className="text-white font-mono text-lg font-semibold tracking-widest">
            {formattedTime}
          </p>
        </div>
      </div>
      <Tabs value={subTab} onValueChange={setSubTab}>
        <TabsList className="mb-4 bg-slate-100 dark:bg-slate-800/60 rounded-xl p-1 gap-0.5 w-full sm:w-auto overflow-x-auto overflow-y-hidden bod-tabs-scroll">
          <TabsTrigger
            value="overview"
            className="rounded-lg text-xs font-medium px-3 py-2 data-[state=active]:bg-white data-[state=active]:dark:bg-slate-700 data-[state=active]:shadow-sm"
          >
            <LayoutDashboard className="mr-1 size-3.5" /> Overview
          </TabsTrigger>
          <TabsTrigger
            value="sales"
            className="rounded-lg text-xs font-medium px-3 py-2 data-[state=active]:bg-white data-[state=active]:dark:bg-slate-700 data-[state=active]:shadow-sm"
          >
            <ShoppingBag className="mr-1 size-3.5" /> Sales
          </TabsTrigger>
          <TabsTrigger
            value="purchases"
            className="rounded-lg text-xs font-medium px-3 py-2 data-[state=active]:bg-white data-[state=active]:dark:bg-slate-700 data-[state=active]:shadow-sm"
          >
            <PackagePlus className="mr-1 size-3.5" /> Purchases
          </TabsTrigger>
          <TabsTrigger
            value="profitability"
            className="rounded-lg text-xs font-medium px-3 py-2 data-[state=active]:bg-white data-[state=active]:dark:bg-slate-700 data-[state=active]:shadow-sm"
          >
            <TrendingUp className="mr-1 size-3.5" /> Profitability
          </TabsTrigger>
          <TabsTrigger
            value="inventory"
            className="rounded-lg text-xs font-medium px-3 py-2 data-[state=active]:bg-white data-[state=active]:dark:bg-slate-700 data-[state=active]:shadow-sm"
          >
            <Boxes className="mr-1 size-3.5" /> Inventory
          </TabsTrigger>
          <TabsTrigger
            value="vendors"
            className="rounded-lg text-xs font-medium px-3 py-2 data-[state=active]:bg-white data-[state=active]:dark:bg-slate-700 data-[state=active]:shadow-sm"
          >
            <Users className="mr-1 size-3.5" /> Vendors
          </TabsTrigger>
          <TabsTrigger
            value="cashflow"
            className="rounded-lg text-xs font-medium px-3 py-2 data-[state=active]:bg-white data-[state=active]:dark:bg-slate-700 data-[state=active]:shadow-sm"
          >
            <Wallet className="mr-1 size-3.5" /> Cash Flow
          </TabsTrigger>
          <TabsTrigger
            value="stores"
            className="rounded-lg text-xs font-medium px-3 py-2 data-[state=active]:bg-white data-[state=active]:dark:bg-slate-700 data-[state=active]:shadow-sm"
          >
            <Building2 className="mr-1 size-3.5" /> Stores
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <TabOverview
            stock={fStock}
            sales={fSales}
            salesHeaders={fSalesHeaders}
            stockLots={fStockLots}
            saleAllocations={fSaleAllocations}
            purchaseHeaders={fPurchaseHeaders}
            salesReturns={fSalesReturns}
            vendors={fVendors}
            vendorTransactions={fVendorTransactions}
            storeLabel={filterLabel}
          />
        </TabsContent>
        <TabsContent value="sales">
          <TabSales
            sales={fSales}
            salesHeaders={fSalesHeaders}
            stockLots={fStockLots}
            saleAllocations={fSaleAllocations}
            salesReturns={fSalesReturns}
          />
        </TabsContent>
        <TabsContent value="purchases">
          <TabPurchases
            purchaseHeaders={fPurchaseHeaders}
            purchaseItems={fPurchaseItems}
            purchaseReturns={fPurchaseReturns}
          />
        </TabsContent>
        <TabsContent value="profitability">
          <TabProfitability
            stock={fStock}
            sales={fSales}
            saleAllocations={fSaleAllocations}
            stockLots={fStockLots}
          />
        </TabsContent>
        <TabsContent value="inventory">
          <TabInventory
            stock={fStock}
            sales={fSales}
            stockLots={fStockLots}
            saleAllocations={fSaleAllocations}
          />
        </TabsContent>
        <TabsContent value="vendors">
          <TabVendors
            vendors={fVendors}
            vendorTransactions={fVendorTransactions}
            vendorPayments={fVendorPayments}
          />
        </TabsContent>
        <TabsContent value="cashflow">
          <TabCashFlow
            sales={fSales}
            salesHeaders={fSalesHeaders}
            purchaseHeaders={fPurchaseHeaders}
            vendorPayments={fVendorPayments}
          />
        </TabsContent>
        <TabsContent value="stores">
          <TabStores
            stock={fStock}
            sales={fSales}
            salesHeaders={fSalesHeaders}
            purchaseHeaders={fPurchaseHeaders}
            stockLots={fStockLots}
            saleAllocations={fSaleAllocations}
            vendors={fVendors}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ─── TAB 1: EXECUTIVE OVERVIEW ────────────────────────────────────────────────

function TabOverview({
  stock,
  sales,
  salesHeaders,
  stockLots,
  saleAllocations,
  purchaseHeaders,
  salesReturns,
  vendors,
  vendorTransactions,
  storeLabel,
}: any) {
  const [period, setPeriod] = useState<"all" | "today" | "yesterday" | "week" | "month" | "custom">("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const handlePeriodChange = (p: "all" | "today" | "yesterday" | "week" | "month" | "custom") => {
    setPeriod(p);
    const todayStr = getLocalDateStr();
    if (p === "all") {
      setDateFrom("");
      setDateTo("");
    } else if (p === "today") {
      setDateFrom(todayStr);
      setDateTo(todayStr);
    } else if (p === "yesterday") {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      const yStr = getLocalDateStr(y);
      setDateFrom(yStr);
      setDateTo(yStr);
    } else if (p === "week") {
      const w = new Date();
      w.setDate(w.getDate() - 6);
      setDateFrom(getLocalDateStr(w));
      setDateTo(todayStr);
    } else if (p === "month") {
      const now = new Date();
      const mStart = new Date(now.getFullYear(), now.getMonth(), 1);
      setDateFrom(getLocalDateStr(mStart));
      setDateTo(todayStr);
    }
  };

  const o = useMemo(() => {
    // 1. Filtered data slices according to active date range
    let fHeaders = salesHeaders || [];
    let fSalesList = sales || [];
    let fPurchases = purchaseHeaders || [];
    let fReturns = salesReturns || [];

    if (dateFrom) {
      fHeaders = fHeaders.filter((h: any) => cleanDate(h.date) >= dateFrom);
      fSalesList = fSalesList.filter((s: any) => cleanDate(s.date) >= dateFrom);
      fPurchases = fPurchases.filter((p: any) => cleanDate(p.date) >= dateFrom);
      fReturns = fReturns.filter((r: any) => cleanDate(r.returnDate) >= dateFrom);
    }
    if (dateTo) {
      fHeaders = fHeaders.filter((h: any) => cleanDate(h.date) <= dateTo);
      fSalesList = fSalesList.filter((s: any) => cleanDate(s.date) <= dateTo);
      fPurchases = fPurchases.filter((p: any) => cleanDate(p.date) <= dateTo);
      fReturns = fReturns.filter((r: any) => cleanDate(r.returnDate) <= dateTo);
    }

    // 2. Sales Metrics (Exact Grand Total from sales_headers or line fallback)
    const totalSales = fHeaders.length > 0
      ? fHeaders.reduce((a: number, h: any) => a + Number(h.grandTotal || 0), 0)
      : fSalesList.reduce((a: number, s: any) => a + Number(s.total || s.amount || 0), 0);

    const totalVat = fSalesList.reduce((a: number, s: any) => a + Number(s.vat || 0), 0);
    const taxableSales = Math.max(0, totalSales - totalVat);
    const totalPaid = fHeaders.length > 0
      ? fHeaders.reduce((a: number, h: any) => a + Number(h.paidAmount || 0), 0)
      : fSalesList.reduce((a: number, s: any) => a + Number(s.paidAmount || 0), 0);
    const totalRemaining = fHeaders.length > 0
      ? fHeaders.reduce((a: number, h: any) => a + Number(h.remaining || 0), 0)
      : fSalesList.reduce((a: number, s: any) => a + Number(s.remaining || 0), 0);
    const invoiceCount = fHeaders.length > 0
      ? fHeaders.length
      : new Set(fSalesList.map((s: any) => s.invoiceNo)).size;

    // 3. Purchase Metrics
    const totalPurchases = fPurchases.reduce((a: number, p: any) => a + Number(p.grandTotal || 0), 0);
    const totalPurchasePaid = fPurchases.reduce((a: number, p: any) => a + Number(p.paidAmount || 0), 0);
    const totalPurchaseRemaining = fPurchases.reduce((a: number, p: any) => a + Number(p.remainingBalance || 0), 0);
    const totalPurchaseVat = fPurchases.reduce((a: number, p: any) => a + Number(p.vatAmount || 0), 0);

    // 4. Inventory Metrics
    const stockValue = stockLots
      .filter((l: any) => l.qty > 0)
      .reduce((a: number, l: any) => a + l.qty * l.purchasePrice, 0);
    const stockQty = stockLots
      .filter((l: any) => l.qty > 0)
      .reduce((a: number, l: any) => a + l.qty, 0);

    // 5. Profit Metrics (taxable sales minus COGS with stock purchase price fallback, minus return refunds)
    const totalProfit = fSalesList.reduce((a: number, s: any) => {
      if (s.saleType === "Warranty") return a;
      const allocs = saleAllocations.filter((al: any) => al.saleId === s.id);
      let cost = 0;
      if (allocs.length > 0) {
        cost = allocs.reduce(
          (c: number, al: any) =>
            c + al.qtyTaken * (stockLots.find((l: any) => l.id === al.lotId)?.purchasePrice || 0),
          0,
        );
      } else {
        const item = stock.find((it: any) => it.code === s.itemCode);
        cost = (item?.purchasePrice || 0) * (s.qty || 1);
      }
      return a + (Number(s.amount || s.total || 0) - cost);
    }, 0) - fReturns.reduce((a: number, r: any) => a + Number(r.refundAmount || 0), 0);

    const vendorPayable = vendors.reduce((a: number, v: any) => {
      const outstanding = getVendorBalance(v.id);
      return a + Math.max(0, outstanding);
    }, 0);

    // 6. Today's Sales (bulletproof local Nepal date comparison)
    const localToday = getLocalDateStr();
    const todayHeaders = (salesHeaders || []).filter((h: any) => cleanDate(h.date) === localToday);
    const todaySalesTotal = todayHeaders.length > 0
      ? todayHeaders.reduce((a: number, h: any) => a + Number(h.grandTotal || 0), 0)
      : (sales || []).filter((s: any) => cleanDate(s.date) === localToday).reduce((a: number, s: any) => a + Number(s.total || s.amount || 0), 0);
    const todayInvoiceCount = todayHeaders.length > 0
      ? todayHeaders.length
      : new Set((sales || []).filter((s: any) => cleanDate(s.date) === localToday).map((s: any) => s.invoiceNo)).size;

    const totalReturnRefund = fReturns.reduce((a: number, r: any) => a + Number(r.refundAmount || 0), 0);
    const avgSaleValue = invoiceCount > 0 ? totalSales / invoiceCount : 0;
    const profitMargin = totalSales > 0 ? (totalProfit / totalSales) * 100 : 0;

    // 7. Monthly Trend (using sales_headers or line items)
    const monthMap = new Map<string, { sales: number; purchases: number }>();
    if (salesHeaders && salesHeaders.length > 0) {
      for (const h of salesHeaders) {
        const m = cleanDate(h.date).slice(0, 7);
        if (m) {
          const e = monthMap.get(m) || { sales: 0, purchases: 0 };
          e.sales += Number(h.grandTotal || 0);
          monthMap.set(m, e);
        }
      }
    } else {
      for (const s of sales) {
        const m = cleanDate(s.date).slice(0, 7);
        if (m) {
          const e = monthMap.get(m) || { sales: 0, purchases: 0 };
          e.sales += Number(s.total || s.amount || 0);
          monthMap.set(m, e);
        }
      }
    }
    for (const p of purchaseHeaders) {
      const m = cleanDate(p.date).slice(0, 7);
      if (m) {
        const e = monthMap.get(m) || { sales: 0, purchases: 0 };
        e.purchases += Number(p.grandTotal || 0);
        monthMap.set(m, e);
      }
    }
    const monthlyTrend = Array.from(monthMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-12)
      .map(([m, v]) => ({ month: m, label: m, sales: v.sales, purchases: v.purchases }));

    // 8. Store Performance Matrix
    const storeMap = new Map<string, { name: string; sales: number; purchases: number }>();
    for (const [id, name] of Object.entries(LOCATION_LABELS)) {
      if (id === WAREHOUSE_ID) continue;
      storeMap.set(id, { name, sales: 0, purchases: 0 });
    }
    if (fHeaders.length > 0) {
      for (const h of fHeaders) {
        const st = storeMap.get(h.storeId || "");
        if (st) st.sales += Number(h.grandTotal || 0);
      }
    } else {
      for (const s of fSalesList) {
        const st = storeMap.get(s.storeId || "");
        if (st) st.sales += Number(s.total || s.amount || 0);
      }
    }
    for (const p of fPurchases) {
      const st = storeMap.get(p.storeId || "");
      if (st) st.purchases += Number(p.grandTotal || 0);
    }
    const storePerf = Array.from(storeMap.values())
      .filter((s) => s.sales > 0 || s.purchases > 0)
      .map((s) => ({
        ...s,
        profit: s.sales - s.purchases,
        margin: s.sales > 0 ? ((s.sales - s.purchases) / s.sales) * 100 : 0,
      }));

    // 9. Payment Methods Breakdown
    const methodMap = new Map<string, number>();
    if (fHeaders.length > 0) {
      for (const h of fHeaders) {
        const m = h.paymentMethod || "Cash";
        methodMap.set(m, (methodMap.get(m) || 0) + Number(h.grandTotal || 0));
      }
    } else {
      for (const s of fSalesList) {
        const m = s.paymentMethod || "Cash";
        methodMap.set(m, (methodMap.get(m) || 0) + Number(s.total || 0));
      }
    }
    const paymentBreakdown = Array.from(methodMap.entries()).map(([name, value]) => ({
      name,
      value,
    }));

    return {
      totalSales,
      taxableSales,
      totalVat,
      totalPaid,
      totalRemaining,
      totalPurchases,
      totalPurchasePaid,
      totalPurchaseRemaining,
      totalPurchaseVat,
      stockValue,
      stockQty,
      totalProfit,
      vendorPayable,
      todaySalesTotal,
      todayInvoiceCount,
      invoiceCount,
      totalReturnRefund,
      avgSaleValue,
      profitMargin,
      monthlyTrend,
      storePerf,
      paymentBreakdown,
    };
  }, [
    stock,
    sales,
    salesHeaders,
    stockLots,
    saleAllocations,
    purchaseHeaders,
    salesReturns,
    vendors,
    vendorTransactions,
    dateFrom,
    dateTo,
  ]);

  return (
    <div className="space-y-4">
      {/* Executive Period Filter Bar */}
      <Card className="p-3 sm:p-4 rounded-xl border border-border/40 bg-slate-50/80 dark:bg-slate-900/60 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mr-1">
              Period:
            </span>
            <Button
              variant={period === "all" ? "default" : "outline"}
              size="sm"
              onClick={() => handlePeriodChange("all")}
              className="h-8 text-xs rounded-lg px-2.5 sm:px-3"
            >
              All Time
            </Button>
            <Button
              variant={period === "today" ? "default" : "outline"}
              size="sm"
              onClick={() => handlePeriodChange("today")}
              className="h-8 text-xs rounded-lg px-2.5 sm:px-3"
            >
              Today
            </Button>
            <Button
              variant={period === "yesterday" ? "default" : "outline"}
              size="sm"
              onClick={() => handlePeriodChange("yesterday")}
              className="h-8 text-xs rounded-lg px-2.5 sm:px-3"
            >
              Yesterday
            </Button>
            <Button
              variant={period === "week" ? "default" : "outline"}
              size="sm"
              onClick={() => handlePeriodChange("week")}
              className="h-8 text-xs rounded-lg px-2.5 sm:px-3"
            >
              Last 7 Days
            </Button>
            <Button
              variant={period === "month" ? "default" : "outline"}
              size="sm"
              onClick={() => handlePeriodChange("month")}
              className="h-8 text-xs rounded-lg px-2.5 sm:px-3"
            >
              This Month
            </Button>
            <Button
              variant={period === "custom" ? "default" : "outline"}
              size="sm"
              onClick={() => setPeriod("custom")}
              className="h-8 text-xs rounded-lg px-2.5 sm:px-3"
            >
              Custom
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(period === "custom" || dateFrom || dateTo) && (
              <div className="flex items-center gap-2">
                <Input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setPeriod("custom");
                  }}
                  className="h-8 w-32 sm:w-36 text-xs rounded-lg"
                />
                <span className="text-xs text-muted-foreground">to</span>
                <Input
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setPeriod("custom");
                  }}
                  className="h-8 w-32 sm:w-36 text-xs rounded-lg"
                />
              </div>
            )}
            <ExportBtn
              onExport={() => {
                exportRows(
                  [
                    { Metric: "Total Invoiced Sales", Value: o.totalSales },
                    { Metric: "Taxable Sales (Ex-VAT)", Value: o.taxableSales },
                    { Metric: "Sales VAT (13%)", Value: o.totalVat },
                    { Metric: "Customer Cash Collected", Value: o.totalPaid },
                    { Metric: "Customer Credit Due", Value: o.totalRemaining },
                    { Metric: "Total Purchases", Value: o.totalPurchases },
                    { Metric: "Purchases Paid", Value: o.totalPurchasePaid },
                    { Metric: "Purchases Due", Value: o.totalPurchaseRemaining },
                    { Metric: "Net Profit", Value: o.totalProfit },
                    { Metric: "Profit Margin", Value: o.profitMargin.toFixed(1) + "%" },
                    { Metric: "Stock Value", Value: o.stockValue },
                    { Metric: "Stock Units", Value: o.stockQty },
                    { Metric: "Vendor Payable", Value: o.vendorPayable },
                    { Metric: "Today's Sales", Value: o.todaySalesTotal },
                    { Metric: "Total Invoices", Value: o.invoiceCount },
                    { Metric: "Avg Sale Value", Value: o.avgSaleValue },
                  ],
                  "Executive Overview",
                  `BOD_Overview_${getLocalDateStr()}.xlsx`,
                );
              }}
            />
          </div>
        </div>
        {(dateFrom || dateTo) && (
          <div className="mt-2 text-[11px] text-muted-foreground flex items-center gap-1.5">
            <span className="inline-block size-1.5 rounded-full bg-emerald-500" />
            Showing metrics from <strong className="text-foreground">{dateFrom || "beginning"}</strong> to{" "}
            <strong className="text-foreground">{dateTo || "today"}</strong>
          </div>
        )}
      </Card>

      {/* Primary KPI Row */}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        <Kpi
          label="Total Sales (Invoiced)"
          value={money(o.totalSales)}
          sub={`${o.invoiceCount} invoices • VAT: ${money(o.totalVat)}`}
          icon={ShoppingBag}
          color="blue"
        />
        <Kpi
          label="Total Purchases"
          value={money(o.totalPurchases)}
          sub={`Paid: ${money(o.totalPurchasePaid)} • Due: ${money(o.totalPurchaseRemaining)}`}
          icon={PackagePlus}
          color="violet"
        />
        <Kpi
          label="Net Profit"
          value={money(o.totalProfit)}
          sub={`${o.profitMargin.toFixed(1)}% margin`}
          icon={TrendingUp}
          color="emerald"
        />
        <Kpi
          label="Stock Value"
          value={money(o.stockValue)}
          sub={`${o.stockQty} units in stock`}
          icon={Boxes}
          color="amber"
        />
        <Kpi
          label="Vendor Payable"
          value={money(o.vendorPayable)}
          sub={`Bills Due: ${money(o.totalPurchaseRemaining)}`}
          icon={Users}
          color="rose"
        />
      </div>

      <hr className="border-border/40" />

      {/* Secondary Metric Row */}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
        <Kpi
          label="Today's Sales"
          value={money(o.todaySalesTotal)}
          sub={`${o.todayInvoiceCount} invoices today`}
          icon={DollarSign}
        />
        <Kpi
          label="Cash Collected (Paid)"
          value={money(o.totalPaid)}
          sub={`Due Credit: ${money(o.totalRemaining)}`}
          icon={CreditCard}
        />
        <Kpi
          label="Taxable Sales (Ex-VAT)"
          value={money(o.taxableSales)}
          sub={`13% VAT: ${money(o.totalVat)}`}
          icon={Banknote}
        />
        <Kpi
          label="Avg Ticket Size"
          value={money(o.avgSaleValue)}
          sub="Per customer invoice"
          icon={Target}
        />
      </div>
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        <ChartCard title="Monthly Sales vs Purchases" chartColor="#3b82f6">
          {o.monthlyTrend.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={o.monthlyTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip content={<CustomTooltip formatter={(v: number) => money(v)} />} />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="sales"
                  stroke="#3b82f6"
                  strokeWidth={2.5}
                  dot={false}
                  name="Sales"
                />
                <Line
                  type="monotone"
                  dataKey="purchases"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={false}
                  name="Purchases"
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <NoData msg="No monthly data yet." />
          )}
        </ChartCard>
        <ChartCard title="Store Performance" chartColor="#f59e0b">
          {o.storePerf.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={o.storePerf}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip content={<CustomTooltip formatter={(v: number) => money(v)} />} />
                <Legend />
                <Bar dataKey="sales" fill="#3b82f6" name="Sales" radius={[4, 4, 0, 0]} />
                <Bar dataKey="purchases" fill="#10b981" name="Purchases" radius={[4, 4, 0, 0]} />
                <Bar dataKey="profit" fill="#f59e0b" name="Profit" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <NoData />
          )}
        </ChartCard>
      </div>
      {o.paymentBreakdown.length > 0 && (
        <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
          <ChartCard title="Sales by Payment Method" chartColor="#8b5cf6">
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={o.paymentBreakdown}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={75}
                >
                  {o.paymentBreakdown.map((_: any, i: number) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip content={<CustomTooltip formatter={(v: number) => money(v)} />} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </ChartCard>
          <Card className="p-3 sm:p-4 rounded-xl border border-border/40">
            <div className="flex items-center gap-2 mb-3">
              <span className="inline-block size-1 rounded-full bg-cyan-500" />
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground sm:text-xs">
                Store Summary
              </p>
            </div>
            <DataTable>
              <thead>
                <tr>
                  <Th>Store</Th>
                  <ThR>Sales</ThR>
                  <ThR>Purchases</ThR>
                  <ThR>Profit</ThR>
                  <ThR>Margin</ThR>
                </tr>
              </thead>
              <tbody>
                {o.storePerf.map((s: any, idx: number) => (
                  <tr
                    key={s.name}
                    className="border-t border-border/50 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors even:bg-white odd:bg-slate-50/30"
                  >
                    <Td className="font-medium">
                      <span className="flex items-center gap-2">
                        <span
                          className="inline-block size-2 rounded-full shrink-0"
                          style={{ backgroundColor: STORE_COLORS[idx % STORE_COLORS.length] }}
                        />
                        {s.name}
                      </span>
                    </Td>
                    <TdR>{money(s.sales)}</TdR>
                    <TdR>{money(s.purchases)}</TdR>
                    <TdR
                      className={
                        s.profit >= 0
                          ? "text-emerald-600 font-semibold"
                          : "text-rose-600 font-semibold"
                      }
                    >
                      {money(s.profit)}
                    </TdR>
                    <TdR className={s.margin >= 0 ? "text-emerald-600" : "text-rose-600"}>
                      {s.margin.toFixed(1)}%
                    </TdR>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </Card>
        </div>
      )}
    </div>
  );
}

// ─── TAB 2: SALES ANALYTICS ──────────────────────────────────────────────────

function TabSales({ sales, salesHeaders, stockLots, saleAllocations, salesReturns }: any) {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    let rows = sales;
    if (dateFrom) rows = rows.filter((s: any) => cleanDate(s.date) >= dateFrom);
    if (dateTo) rows = rows.filter((s: any) => cleanDate(s.date) <= dateTo);
    const t = q.trim().toLowerCase();
    if (t)
      rows = rows.filter(
        (s: any) =>
          s.invoiceNo.toLowerCase().includes(t) ||
          s.customer.toLowerCase().includes(t) ||
          s.itemName.toLowerCase().includes(t) ||
          s.itemCode.toLowerCase().includes(t),
      );
    return rows;
  }, [sales, dateFrom, dateTo, q]);

  const grouped = useMemo(() => {
    const headerMap = new Map<string, any>((salesHeaders || []).map((h: any) => [h.invoiceNo, h]));
    const map = new Map<
      string,
      {
        invoiceNo: string;
        date: string;
        customer: string;
        saleType: string;
        status: string;
        items: any[];
        grandTotal: number;
        paidAmount: number;
        remaining: number;
        paymentMethod: string;
        storeId: string;
      }
    >();
    for (const s of filtered) {
      const existing = map.get(s.invoiceNo);
      const allocs = saleAllocations.filter((a: any) => a.saleId === s.id);
      const lotInfo = allocs
        .map((a: any) => {
          const lot = stockLots.find((l: any) => l.id === a.lotId);
          return lot ? `${lot.lotNo}(${a.qtyTaken})` : "";
        })
        .filter(Boolean)
        .join(", ");
      if (existing) {
        existing.items.push({ ...s, lotInfo });
        if (!headerMap.has(s.invoiceNo)) {
          existing.grandTotal += s.total;
        }
      } else {
        const h = headerMap.get(s.invoiceNo);
        map.set(s.invoiceNo, {
          invoiceNo: s.invoiceNo,
          date: s.date,
          customer: s.customer,
          saleType: s.saleType,
          status: s.status,
          items: [{ ...s, lotInfo }],
          grandTotal: h ? h.grandTotal : s.total,
          paidAmount: h ? h.paidAmount : s.paidAmount,
          remaining: h ? h.remaining : s.remaining,
          paymentMethod: s.paymentMethod,
          storeId: s.storeId,
        });
      }
    }
    return Array.from(map.values());
  }, [filtered, salesHeaders, saleAllocations, stockLots]);

  const a = useMemo(() => {
    const totalGrand = grouped.reduce((a, r) => a + r.grandTotal, 0);
    const totalPaid = grouped.reduce((a, r) => a + r.paidAmount, 0);
    const totalVat = filtered.reduce((a: number, s: any) => a + s.vat, 0);
    const creditSales = grouped
      .filter((r) => r.saleType === "Credit")
      .reduce((a, r) => a + r.grandTotal, 0);
    const creditPct = totalGrand > 0 ? (creditSales / totalGrand) * 100 : 0;
    const totalReturns = salesReturns
      .filter((r: any) => {
        const rd = cleanDate(r.returnDate);
        if (dateFrom && rd < dateFrom) return false;
        if (dateTo && rd > dateTo) return false;
        return true;
      })
      .reduce((a: number, r: any) => a + r.refundAmount, 0);
    const returnRate = totalGrand > 0 ? (totalReturns / totalGrand) * 100 : 0;

    const dailyMap = new Map<string, number>();
    for (const s of filtered) {
      const d = cleanDate(s.date);
      if (d) dailyMap.set(d, (dailyMap.get(d) || 0) + (s.total || s.amount || 0));
    }
    const dailyTrend = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, total]) => ({ date: shortMonth(date), label: date, total }));

    const catMap = new Map<string, number>();
    for (const s of filtered) {
      const c = s.category || "Uncategorized";
      catMap.set(c, (catMap.get(c) || 0) + s.amount);
    }
    const categoryBreakdown = Array.from(catMap.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);

    const brandMap = new Map<string, { sales: number; qty: number; profit: number }>();
    for (const s of filtered) {
      const b = s.brand || "Unknown";
      const e = brandMap.get(b) || { sales: 0, qty: 0, profit: 0 };
      e.sales += s.amount;
      e.qty += s.qty;
      const allocs = saleAllocations.filter((al: any) => al.saleId === s.id);
      const cost = allocs.reduce(
        (c: number, al: any) =>
          c + al.qtyTaken * (stockLots.find((l: any) => l.id === al.lotId)?.purchasePrice || 0),
        0,
      );
      e.profit += s.amount - cost;
      brandMap.set(b, e);
    }
    const brandPerformance = Array.from(brandMap.entries())
      .map(([brand, v]) => ({
        brand,
        sales: v.sales,
        qty: v.qty,
        profit: v.profit,
        margin: v.sales > 0 ? (v.profit / v.sales) * 100 : 0,
      }))
      .sort((a, b) => b.sales - a.sales);

    const itemMap = new Map<
      string,
      { name: string; code: string; qty: number; revenue: number; profit: number }
    >();
    for (const s of filtered) {
      const key = s.itemCode;
      const e = itemMap.get(key) || {
        name: s.itemName,
        code: s.itemCode,
        qty: 0,
        revenue: 0,
        profit: 0,
      };
      e.qty += s.qty;
      e.revenue += s.amount;
      const allocs = saleAllocations.filter((al: any) => al.saleId === s.id);
      const cost = allocs.reduce(
        (c: number, al: any) =>
          c + al.qtyTaken * (stockLots.find((l: any) => l.id === al.lotId)?.purchasePrice || 0),
        0,
      );
      e.profit += s.amount - cost;
      itemMap.set(key, e);
    }
    const topItems = Array.from(itemMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 15);

    const methodMap = new Map<string, number>();
    for (const s of filtered) {
      const m = s.paymentMethod || "Cash";
      methodMap.set(m, (methodMap.get(m) || 0) + s.total);
    }
    const paymentBreakdown = Array.from(methodMap.entries()).map(([name, value]) => ({
      name,
      value,
    }));

    return {
      totalGrand,
      totalPaid,
      totalVat,
      creditPct,
      returnRate,
      totalReturns,
      dailyTrend,
      categoryBreakdown,
      brandPerformance,
      topItems,
      paymentBreakdown,
    };
  }, [filtered, grouped, salesReturns, saleAllocations, stockLots, dateFrom, dateTo]);

  function onExport() {
    const rows: any[] = [];
    for (const g of grouped) {
      for (const it of g.items) {
        rows.push({
          Invoice: g.invoiceNo,
          Date: g.date,
          Customer: g.customer,
          "Item Code": it.itemCode,
          Item: it.itemName,
          Qty: it.qty,
          Rate: it.rate,
          Amount: it.amount,
          VAT: it.vat,
          Total: it.total,
          "Sale Type": g.saleType,
          Status: g.status,
          "Paid Amount": g.paidAmount,
          Remaining: g.remaining,
          "Lot Info": it.lotInfo,
        });
      }
    }
    if (rows.length === 0) {
      toast.error("No data");
      return;
    }
    exportRows(rows, "BOD Sales", `BOD_Sales_${today()}.xlsx`);
  }

  function today() {
    return getLocalDateStr();
  }

  return (
    <div className="space-y-4">
      <Card className="p-3 sm:p-4 rounded-xl border border-border/40 bg-slate-50/80 dark:bg-slate-900/60">
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-5">
          <div>
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
              From
            </Label>
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-9 rounded-lg text-xs"
            />
          </div>
          <div>
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
              To
            </Label>
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-9 rounded-lg text-xs"
            />
          </div>
          <div>
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
              Search
            </Label>
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Invoice, customer, item..."
              className="h-9 rounded-lg text-xs"
            />
          </div>
          <div className="flex items-end sm:col-span-2">
            <ExportBtn onExport={onExport} />
          </div>
        </div>
      </Card>
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        <Kpi label="Invoices" value={String(grouped.length)} icon={ReceiptText} />
        <Kpi label="Revenue" value={money(a.totalGrand)} icon={DollarSign} />
        <Kpi
          label="Avg Sale"
          value={money(grouped.length > 0 ? a.totalGrand / grouped.length : 0)}
          icon={Target}
        />
        <Kpi label="VAT Collected" value={money(a.totalVat)} icon={CreditCard} />
        <Kpi label="Credit Sales" value={a.creditPct.toFixed(1) + "%"} icon={Banknote} />
        <Kpi
          label="Return Rate"
          value={a.returnRate.toFixed(1) + "%"}
          sub={money(a.totalReturns) + " refund"}
          icon={RotateCcw}
        />
      </div>
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        <ChartCard title="Daily Sales Trend" chartColor="#3b82f6">
          {a.dailyTrend.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={a.dailyTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip content={<CustomTooltip formatter={(v: number) => money(v)} />} />
                <Bar dataKey="total" fill="#3b82f6" name="Sales" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <NoData />
          )}
        </ChartCard>
        <ChartCard title="Sales by Category" chartColor="#10b981">
          {a.categoryBreakdown.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={a.categoryBreakdown}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={75}
                >
                  {a.categoryBreakdown.map((_: any, i: number) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip content={<CustomTooltip formatter={(v: number) => money(v)} />} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <NoData />
          )}
        </ChartCard>
      </div>
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        <ChartCard title="Sales by Payment Method" chartColor="#8b5cf6">
          {a.paymentBreakdown.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={a.paymentBreakdown}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={75}
                >
                  {a.paymentBreakdown.map((_: any, i: number) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip content={<CustomTooltip formatter={(v: number) => money(v)} />} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <NoData />
          )}
        </ChartCard>
        <ChartCard title="Brand Performance" chartColor="#f59e0b">
          {a.brandPerformance.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={a.brandPerformance.slice(0, 8)} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="brand" tick={{ fontSize: 10 }} width={80} />
                <Tooltip content={<CustomTooltip formatter={(v: number) => money(v)} />} />
                <Bar dataKey="sales" fill="#10b981" name="Sales" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <NoData />
          )}
        </ChartCard>
      </div>
      {a.brandPerformance.length > 0 && (
        <DataTable>
          <thead>
            <tr>
              <Th>Brand</Th>
              <ThR>Sales</ThR>
              <ThR>Qty</ThR>
              <ThR>Profit</ThR>
              <ThR>Margin</ThR>
            </tr>
          </thead>
          <tbody>
            {a.brandPerformance.map((b: any) => (
              <tr
                key={b.brand}
                className="border-t border-border/50 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors even:bg-white odd:bg-slate-50/30"
              >
                <Td className="font-medium">{b.brand}</Td>
                <TdR className="font-semibold">{money(b.sales)}</TdR>
                <TdR>{b.qty}</TdR>
                <TdR
                  className={
                    b.profit >= 0 ? "text-emerald-600 font-semibold" : "text-rose-600 font-semibold"
                  }
                >
                  {money(b.profit)}
                </TdR>
                <TdR>{b.margin.toFixed(1)}%</TdR>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
      {a.topItems.length > 0 && (
        <DataTable>
          <thead>
            <tr>
              <Th>Item</Th>
              <Th>Code</Th>
              <ThR>Qty Sold</ThR>
              <ThR>Revenue</ThR>
              <ThR>Profit</ThR>
              <ThR>Margin</ThR>
            </tr>
          </thead>
          <tbody>
            {a.topItems.map((it: any, i: number) => (
              <tr
                key={it.code}
                className="border-t border-border/50 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors even:bg-white odd:bg-slate-50/30"
              >
                <Td className="font-medium">
                  {i + 1}. {it.name}
                </Td>
                <Td className="font-mono">{it.code}</Td>
                <TdR>{it.qty}</TdR>
                <TdR className="font-semibold">{money(it.revenue)}</TdR>
                <TdR
                  className={
                    it.profit >= 0
                      ? "text-emerald-600 font-semibold"
                      : "text-rose-600 font-semibold"
                  }
                >
                  {money(it.profit)}
                </TdR>
                <TdR>{it.revenue > 0 ? ((it.profit / it.revenue) * 100).toFixed(1) : 0}%</TdR>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
    </div>
  );
}

function ReceiptText({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
      <path d="M14 8h-4" />
      <path d="M16 12h-6" />
      <path d="M10 16h6" />
    </svg>
  );
}

// ─── TAB 3: PURCHASE ANALYTICS ────────────────────────────────────────────────

function TabPurchases({ purchaseHeaders, purchaseItems, purchaseReturns }: any) {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    let rows = purchaseHeaders;
    if (dateFrom) rows = rows.filter((p: any) => cleanDate(p.date) >= dateFrom);
    if (dateTo) rows = rows.filter((p: any) => cleanDate(p.date) <= dateTo);
    const t = q.trim().toLowerCase();
    if (t)
      rows = rows.filter(
        (p: any) =>
          p.purchaseNo.toLowerCase().includes(t) ||
          p.supplierName.toLowerCase().includes(t) ||
          p.supplierInvoiceNo.toLowerCase().includes(t),
      );
    return rows;
  }, [purchaseHeaders, dateFrom, dateTo, q]);

  const a = useMemo(() => {
    const totalGrand = filtered.reduce((a: number, p: any) => a + p.grandTotal, 0);
    const totalPaid = filtered.reduce((a: number, p: any) => a + p.paidAmount, 0);
    const totalVat = filtered.reduce((a: number, p: any) => a + p.vatAmount, 0);
    const creditPurchases = filtered
      .filter((p: any) => p.purchaseType === "Credit")
      .reduce((a: number, p: any) => a + p.grandTotal, 0);
    const creditPct = totalGrand > 0 ? (creditPurchases / totalGrand) * 100 : 0;
    const totalReturns = purchaseReturns
      .filter((r: any) => {
        const rd = cleanDate(r.returnDate);
        if (dateFrom && rd < dateFrom) return false;
        if (dateTo && rd > dateTo) return false;
        return true;
      })
      .reduce((a: number, r: any) => a + r.refundAmount, 0);

    const dailyMap = new Map<string, number>();
    for (const p of filtered) {
      const d = cleanDate(p.date);
      if (d) dailyMap.set(d, (dailyMap.get(d) || 0) + p.grandTotal);
    }
    const dailyTrend = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, total]) => ({ date: shortMonth(date), label: date, total }));

    const supplierMap = new Map<
      string,
      { name: string; purchases: number; count: number; paid: number; remaining: number }
    >();
    for (const p of filtered) {
      const e = supplierMap.get(p.supplierName) || {
        name: p.supplierName,
        purchases: 0,
        count: 0,
        paid: 0,
        remaining: 0,
      };
      e.purchases += p.grandTotal;
      e.count++;
      e.paid += p.paidAmount;
      e.remaining += p.remainingBalance;
      supplierMap.set(p.supplierName, e);
    }
    const topSuppliers = Array.from(supplierMap.values()).sort((a, b) => b.purchases - a.purchases);

    const catMap = new Map<string, { amount: number; qty: number }>();
    const filteredIds = new Set(filtered.map((p: any) => p.id));
    for (const pi of purchaseItems) {
      if (!filteredIds.has(pi.purchaseHeaderId)) continue;
      const c = pi.category || "Uncategorized";
      const e = catMap.get(c) || { amount: 0, qty: 0 };
      e.amount += pi.total;
      e.qty += pi.qty;
      catMap.set(c, e);
    }
    const categoryBreakdown = Array.from(catMap.entries())
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.amount - a.amount);

    const brandMap = new Map<string, number>();
    for (const pi of purchaseItems) {
      if (!filteredIds.has(pi.purchaseHeaderId)) continue;
      const b = pi.brand || "Unknown";
      brandMap.set(b, (brandMap.get(b) || 0) + pi.total);
    }
    const brandBreakdown = Array.from(brandMap.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);

    return {
      totalGrand,
      totalPaid,
      totalVat,
      creditPct,
      totalReturns,
      dailyTrend,
      topSuppliers,
      categoryBreakdown,
      brandBreakdown,
    };
  }, [filtered, purchaseItems, purchaseReturns, dateFrom, dateTo]);

  function today() {
    return getLocalDateStr();
  }

  return (
    <div className="space-y-4">
      <Card className="p-3 sm:p-4 rounded-xl border border-border/40 bg-slate-50/80 dark:bg-slate-900/60">
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-5">
          <div>
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
              From
            </Label>
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-9 rounded-lg text-xs"
            />
          </div>
          <div>
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
              To
            </Label>
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-9 rounded-lg text-xs"
            />
          </div>
          <div>
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
              Search
            </Label>
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Purchase no, supplier..."
              className="h-9 rounded-lg text-xs"
            />
          </div>
          <div className="flex items-end sm:col-span-2">
            <ExportBtn
              onExport={() => {
                exportRows(
                  filtered.map((p: any) => ({
                    "Purchase No": p.purchaseNo,
                    Date: p.date,
                    Supplier: p.supplierName,
                    "Grand Total": p.grandTotal,
                    Paid: p.paidAmount,
                    Remaining: p.remainingBalance,
                    Type: p.purchaseType,
                  })),
                  "BOD Purchases",
                  `BOD_Purchases_${today()}.xlsx`,
                );
              }}
            />
          </div>
        </div>
      </Card>
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        <Kpi label="Purchases" value={String(filtered.length)} icon={PackagePlus} />
        <Kpi label="Total Value" value={money(a.totalGrand)} icon={DollarSign} />
        <Kpi label="VAT Input" value={money(a.totalVat)} icon={CreditCard} />
        <Kpi label="Credit %" value={a.creditPct.toFixed(1) + "%"} icon={Banknote} />
        <Kpi label="Returns" value={money(a.totalReturns)} icon={RotateCcw} />
      </div>
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        <ChartCard title="Purchase Trend" chartColor="#10b981">
          {a.dailyTrend.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={a.dailyTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip content={<CustomTooltip formatter={(v: number) => money(v)} />} />
                <Line
                  type="monotone"
                  dataKey="total"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={false}
                  name="Purchases"
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <NoData />
          )}
        </ChartCard>
        <ChartCard title="Purchases by Category" chartColor="#f59e0b">
          {a.categoryBreakdown.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={a.categoryBreakdown}
                  dataKey="amount"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={75}
                >
                  {a.categoryBreakdown.map((_: any, i: number) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip content={<CustomTooltip formatter={(v: number) => money(v)} />} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <NoData />
          )}
        </ChartCard>
      </div>
      {a.brandBreakdown.length > 0 && (
        <ChartCard title="Purchases by Brand" chartColor="#8b5cf6">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={a.brandBreakdown}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip content={<CustomTooltip formatter={(v: number) => money(v)} />} />
              <Bar dataKey="value" fill="#8b5cf6" name="Amount" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      )}
      {a.topSuppliers.length > 0 && (
        <DataTable>
          <thead>
            <tr>
              <Th>Supplier</Th>
              <ThR>Purchases</ThR>
              <ThR>Count</ThR>
              <ThR>Paid</ThR>
              <ThR>Outstanding</ThR>
            </tr>
          </thead>
          <tbody>
            {a.topSuppliers.map((s) => (
              <tr
                key={s.name}
                className="border-t border-border/50 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors even:bg-white odd:bg-slate-50/30"
              >
                <Td className="font-medium">{s.name}</Td>
                <TdR className="font-semibold">{money(s.purchases)}</TdR>
                <TdR>{s.count}</TdR>
                <TdR>{money(s.paid)}</TdR>
                <TdR className={s.remaining > 0 ? "text-rose-600 font-semibold" : ""}>
                  {money(s.remaining)}
                </TdR>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
    </div>
  );
}

// ─── TAB 4: PROFITABILITY DEEP DIVE ───────────────────────────────────────────

function TabProfitability({ stock, sales, saleAllocations, stockLots }: any) {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    let rows = sales;
    if (dateFrom) rows = rows.filter((s: any) => cleanDate(s.date) >= dateFrom);
    if (dateTo) rows = rows.filter((s: any) => cleanDate(s.date) <= dateTo);
    const t = q.trim().toLowerCase();
    if (t)
      rows = rows.filter(
        (s: any) =>
          s.invoiceNo.toLowerCase().includes(t) ||
          s.customer.toLowerCase().includes(t) ||
          s.itemName.toLowerCase().includes(t),
      );
    return rows;
  }, [sales, dateFrom, dateTo, q]);

  const a = useMemo(() => {
    let totalRevenue = 0,
      totalCost = 0;
    const catMap = new Map<string, { revenue: number; cost: number }>();
    const brandMap = new Map<string, { revenue: number; cost: number }>();
    const storeMap = new Map<string, { revenue: number; cost: number }>();
    const itemMap = new Map<
      string,
      { name: string; code: string; revenue: number; cost: number; qty: number }
    >();
    const dailyMap = new Map<string, { revenue: number; cost: number }>();

    for (const s of filtered) {
      const allocs = saleAllocations.filter((al: any) => al.saleId === s.id);
      let cost = 0;
      if (allocs.length > 0) {
        cost = allocs.reduce(
          (c: number, al: any) =>
            c + al.qtyTaken * (stockLots.find((l: any) => l.id === al.lotId)?.purchasePrice || 0),
          0,
        );
      } else {
        const item = (stock || []).find((it: any) => it.code === s.itemCode);
        cost = (item?.purchasePrice || 0) * (s.qty || 1);
      }
      const profit = s.amount - cost;
      totalRevenue += s.amount;
      totalCost += cost;

      const cat = s.category || "Uncategorized";
      const ce = catMap.get(cat) || { revenue: 0, cost: 0 };
      ce.revenue += s.amount;
      ce.cost += cost;
      catMap.set(cat, ce);
      const br = s.brand || "Unknown";
      const be = brandMap.get(br) || { revenue: 0, cost: 0 };
      be.revenue += s.amount;
      be.cost += cost;
      brandMap.set(br, be);
      const st = LOCATION_LABELS[s.storeId] || "Unknown";
      const se = storeMap.get(st) || { revenue: 0, cost: 0 };
      se.revenue += s.amount;
      se.cost += cost;
      storeMap.set(st, se);
      const key = s.itemCode;
      const ie = itemMap.get(key) || {
        name: s.itemName,
        code: s.itemCode,
        revenue: 0,
        cost: 0,
        qty: 0,
      };
      ie.revenue += s.amount;
      ie.cost += cost;
      ie.qty += s.qty;
      itemMap.set(key, ie);
      const day = s.date?.slice(0, 10);
      if (day) {
        const de = dailyMap.get(day) || { revenue: 0, cost: 0 };
        de.revenue += s.amount;
        de.cost += cost;
        dailyMap.set(day, de);
      }
    }

    const totalProfit = totalRevenue - totalCost;
    const avgMargin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;

    const categoryData = Array.from(catMap.entries())
      .map(([name, v]) => ({
        name,
        revenue: v.revenue,
        cost: v.cost,
        profit: v.revenue - v.cost,
        margin: v.revenue > 0 ? ((v.revenue - v.cost) / v.revenue) * 100 : 0,
      }))
      .sort((a, b) => b.profit - a.profit);

    const brandData = Array.from(brandMap.entries())
      .map(([name, v]) => ({
        name,
        revenue: v.revenue,
        cost: v.cost,
        profit: v.revenue - v.cost,
        margin: v.revenue > 0 ? ((v.revenue - v.cost) / v.revenue) * 100 : 0,
      }))
      .sort((a, b) => b.profit - a.profit);

    const storeData = Array.from(storeMap.entries())
      .map(([name, v]) => ({
        name,
        revenue: v.revenue,
        cost: v.cost,
        profit: v.revenue - v.cost,
        margin: v.revenue > 0 ? ((v.revenue - v.cost) / v.revenue) * 100 : 0,
      }))
      .sort((a, b) => b.profit - a.profit);

    const itemData = Array.from(itemMap.values())
      .map((v) => ({
        ...v,
        profit: v.revenue - v.cost,
        margin: v.revenue > 0 ? ((v.revenue - v.cost) / v.revenue) * 100 : 0,
      }))
      .sort((a, b) => b.profit - a.profit);
    const top10 = itemData.slice(0, 10);
    const bottom10 = itemData
      .filter((i) => i.revenue > 0)
      .slice(-10)
      .reverse();

    const trendData = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, v]) => ({
        date: shortMonth(day),
        revenue: v.revenue,
        cost: v.cost,
        profit: v.revenue - v.cost,
        margin: v.revenue > 0 ? ((v.revenue - v.cost) / v.revenue) * 100 : 0,
      }));

    return {
      totalRevenue,
      totalCost,
      totalProfit,
      avgMargin,
      categoryData,
      brandData,
      storeData,
      itemData,
      top10,
      bottom10,
      trendData,
    };
  }, [filtered, saleAllocations, stockLots, dateFrom, dateTo]);

  function today() {
    return getLocalDateStr();
  }

  return (
    <div className="space-y-4">
      <Card className="p-3 sm:p-4 rounded-xl border border-border/40 bg-slate-50/80 dark:bg-slate-900/60">
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-5">
          <div>
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
              From
            </Label>
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-9 rounded-lg text-xs"
            />
          </div>
          <div>
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
              To
            </Label>
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-9 rounded-lg text-xs"
            />
          </div>
          <div>
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
              Search
            </Label>
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Invoice, customer, item..."
              className="h-9 rounded-lg text-xs"
            />
          </div>
          <div className="flex items-end sm:col-span-2">
            <ExportBtn
              onExport={() => {
                exportRows(
                  a.categoryData.map((c) => ({
                    Category: c.name,
                    Revenue: c.revenue,
                    Cost: c.cost,
                    Profit: c.profit,
                    Margin: c.margin.toFixed(1) + "%",
                  })),
                  "Profit by Category",
                  `BOD_Profit_Cat_${today()}.xlsx`,
                );
              }}
            />
          </div>
        </div>
      </Card>
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 lg:grid-cols-4">
        <Kpi label="Revenue" value={money(a.totalRevenue)} icon={DollarSign} />
        <Kpi label="Cost of Goods" value={money(a.totalCost)} icon={PackagePlus} />
        <Kpi label="Net Profit" value={money(a.totalProfit)} icon={TrendingUp} color="emerald" />
        <Kpi label="Avg Margin" value={a.avgMargin.toFixed(1) + "%"} icon={Target} />
      </div>
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        <ChartCard title="Profit Margin Trend" chartColor="#3b82f6">
          {a.trendData.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={a.trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip
                  content={
                    <CustomTooltip
                      formatter={(v: number, name: string) =>
                        name === "margin" ? v.toFixed(1) + "%" : money(v)
                      }
                    />
                  }
                />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="revenue"
                  stroke="#3b82f6"
                  strokeWidth={2.5}
                  dot={false}
                  name="Revenue"
                />
                <Line
                  type="monotone"
                  dataKey="cost"
                  stroke="#f59e0b"
                  strokeWidth={2.5}
                  dot={false}
                  name="Cost"
                />
                <Line
                  type="monotone"
                  dataKey="profit"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={false}
                  name="Profit"
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <NoData />
          )}
        </ChartCard>
        <ChartCard title="Profit by Category" chartColor="#f59e0b">
          {a.categoryData.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={a.categoryData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip content={<CustomTooltip formatter={(v: number) => money(v)} />} />
                <Legend />
                <Bar dataKey="revenue" fill="#3b82f6" name="Revenue" radius={[4, 4, 0, 0]} />
                <Bar dataKey="cost" fill="#f59e0b" name="Cost" radius={[4, 4, 0, 0]} />
                <Bar dataKey="profit" fill="#10b981" name="Profit" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <NoData />
          )}
        </ChartCard>
      </div>
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        <ChartCard title="Profit by Brand" chartColor="#8b5cf6">
          {a.brandData.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={a.brandData.slice(0, 10)}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip content={<CustomTooltip formatter={(v: number) => money(v)} />} />
                <Bar dataKey="profit" fill="#8b5cf6" name="Profit" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <NoData />
          )}
        </ChartCard>
        <ChartCard title="Profit by Store" chartColor="#06b6d4">
          {a.storeData.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={a.storeData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip content={<CustomTooltip formatter={(v: number) => money(v)} />} />
                <Legend />
                <Bar dataKey="revenue" fill="#3b82f6" name="Revenue" radius={[4, 4, 0, 0]} />
                <Bar dataKey="profit" fill="#10b981" name="Profit" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <NoData />
          )}
        </ChartCard>
      </div>
      {a.top10.length > 0 && (
        <DataTable>
          <thead>
            <tr>
              <Th>#</Th>
              <Th>Item</Th>
              <Th>Code</Th>
              <ThR>Qty</ThR>
              <ThR>Revenue</ThR>
              <ThR>Cost</ThR>
              <ThR>Profit</ThR>
              <ThR>Margin</ThR>
            </tr>
          </thead>
          <tbody>
            {a.top10.map((it, i) => (
              <tr
                key={it.code}
                className="border-t border-border/50 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors even:bg-white odd:bg-slate-50/30"
              >
                <Td>{i + 1}</Td>
                <Td className="font-medium">{it.name}</Td>
                <Td className="font-mono">{it.code}</Td>
                <TdR>{it.qty}</TdR>
                <TdR className="font-semibold">{money(it.revenue)}</TdR>
                <TdR>{money(it.cost)}</TdR>
                <TdR
                  className={
                    it.profit >= 0
                      ? "text-emerald-600 font-semibold"
                      : "text-rose-600 font-semibold"
                  }
                >
                  {money(it.profit)}
                </TdR>
                <TdR>{it.margin.toFixed(1)}%</TdR>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
      {a.bottom10.length > 0 && (
        <DataTable>
          <thead>
            <tr>
              <Th>#</Th>
              <Th>Item</Th>
              <Th>Code</Th>
              <ThR>Qty</ThR>
              <ThR>Revenue</ThR>
              <ThR>Cost</ThR>
              <ThR>Profit</ThR>
              <ThR>Margin</ThR>
            </tr>
          </thead>
          <tbody>
            {a.bottom10.map((it, i) => (
              <tr
                key={it.code}
                className="border-t border-border/50 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors even:bg-white odd:bg-slate-50/30"
              >
                <Td>{i + 1}</Td>
                <Td className="font-medium">{it.name}</Td>
                <Td className="font-mono">{it.code}</Td>
                <TdR>{it.qty}</TdR>
                <TdR className="font-semibold">{money(it.revenue)}</TdR>
                <TdR>{money(it.cost)}</TdR>
                <TdR
                  className={
                    it.profit >= 0
                      ? "text-emerald-600 font-semibold"
                      : "text-rose-600 font-semibold"
                  }
                >
                  {money(it.profit)}
                </TdR>
                <TdR>{it.margin.toFixed(1)}%</TdR>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
      {a.storeData.length > 0 && (
        <DataTable>
          <thead>
            <tr>
              <Th>Store</Th>
              <ThR>Revenue</ThR>
              <ThR>Cost</ThR>
              <ThR>Profit</ThR>
              <ThR>Margin</ThR>
            </tr>
          </thead>
          <tbody>
            {a.storeData.map((s) => (
              <tr
                key={s.name}
                className="border-t border-border/50 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors even:bg-white odd:bg-slate-50/30"
              >
                <Td className="font-medium">{s.name}</Td>
                <TdR className="font-semibold">{money(s.revenue)}</TdR>
                <TdR>{money(s.cost)}</TdR>
                <TdR
                  className={
                    s.profit >= 0 ? "text-emerald-600 font-semibold" : "text-rose-600 font-semibold"
                  }
                >
                  {money(s.profit)}
                </TdR>
                <TdR>{s.margin.toFixed(1)}%</TdR>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-border font-semibold bg-slate-100 dark:bg-slate-800">
              <Td>Total</Td>
              <TdR>{money(a.totalRevenue)}</TdR>
              <TdR>{money(a.totalCost)}</TdR>
              <TdR className={a.totalProfit >= 0 ? "text-emerald-600" : "text-rose-600"}>
                {money(a.totalProfit)}
              </TdR>
              <TdR>{a.avgMargin.toFixed(1)}%</TdR>
            </tr>
          </tfoot>
        </DataTable>
      )}
    </div>
  );
}

// ─── TAB 5: INVENTORY INTELLIGENCE ────────────────────────────────────────────

function TabInventory({ stock, sales, stockLots, saleAllocations }: any) {
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const a = useMemo(() => {
    let items = stock;
    if (q.trim()) {
      const t = q.trim().toLowerCase();
      items = items.filter(
        (s: any) =>
          s.name.toLowerCase().includes(t) ||
          s.code.toLowerCase().includes(t) ||
          s.brand.toLowerCase().includes(t) ||
          s.category.toLowerCase().includes(t),
      );
    }

    const stockValue = items.reduce((a: number, s: any) => a + s.qty * s.purchasePrice, 0);
    const totalQty = items.reduce((a: number, s: any) => a + s.qty, 0);

    const today = new Date();
    const saleItemMap = new Map<string, { totalSold: number; lastSaleDate: string }>();
    for (const al of saleAllocations || []) {
      const sale = sales.find((s: any) => s.id === al.saleId);
      if (!sale) continue;
      const e = saleItemMap.get(sale.itemCode) || { totalSold: 0, lastSaleDate: "" };
      e.totalSold += al.qtyTaken;
      if (sale.date > e.lastSaleDate) e.lastSaleDate = sale.date;
      saleItemMap.set(sale.itemCode, e);
    }

    const stockAge = items.map((s: any) => {
      const lots = stockLots.filter((l: any) => l.itemCode === s.code && l.qty > 0);
      const oldestDate =
        lots.length > 0
          ? lots.reduce((min: string, l: any) => (!min || l.date < min ? l.date : min), "")
          : "";
      const daysInStock = oldestDate
        ? Math.floor((today.getTime() - new Date(oldestDate).getTime()) / 86400000)
        : 0;
      const saleInfo = saleItemMap.get(s.code);
      const turnover = saleInfo ? saleInfo.totalSold : 0;
      return {
        ...s,
        daysInStock,
        turnover,
        oldestDate,
        lastSaleDate: saleInfo?.lastSaleDate || "",
      };
    });

    const fastMoving = [...stockAge]
      .filter((s) => s.turnover > 0)
      .sort((a, b) => b.turnover - a.turnover)
      .slice(0, 10);
    const slowMoving = [...stockAge]
      .filter((s) => s.turnover > 0 && s.turnover <= 2)
      .sort((a, b) => a.turnover - b.turnover)
      .slice(0, 10);
    const deadStock = [...stockAge]
      .filter((s) => s.turnover === 0 && s.qty > 0)
      .sort((a, b) => b.daysInStock - a.daysInStock)
      .slice(0, 20);
    const lowStock = [...stockAge]
      .filter((s) => s.qty > 0 && s.qty <= 3)
      .sort((a, b) => a.qty - b.qty);

    const ageBuckets = [
      { label: "0-7 days", count: 0, value: 0 },
      { label: "8-30 days", count: 0, value: 0 },
      { label: "31-60 days", count: 0, value: 0 },
      { label: "61-90 days", count: 0, value: 0 },
      { label: "90+ days", count: 0, value: 0 },
    ];
    for (const s of stockAge) {
      const d = s.daysInStock;
      const bucket = d <= 7 ? 0 : d <= 30 ? 1 : d <= 60 ? 2 : d <= 90 ? 3 : 4;
      ageBuckets[bucket]!.count += s.qty;
      ageBuckets[bucket]!.value += s.qty * s.purchasePrice;
    }

    let filteredStock = stockAge;
    if (statusFilter === "low") filteredStock = lowStock;
    else if (statusFilter === "dead") filteredStock = deadStock;
    else if (statusFilter === "fast") filteredStock = fastMoving;
    else if (statusFilter === "slow") filteredStock = slowMoving;

    const catMap = new Map<string, { qty: number; value: number }>();
    for (const s of items) {
      const c = s.category || "Uncategorized";
      const e = catMap.get(c) || { qty: 0, value: 0 };
      e.qty += s.qty;
      e.value += s.qty * s.purchasePrice;
      catMap.set(c, e);
    }
    const categoryBreakdown = Array.from(catMap.entries()).map(([name, v]) => ({ name, ...v }));

    return {
      stockValue,
      totalQty,
      fastMoving,
      slowMoving,
      deadStock,
      lowStock,
      ageBuckets,
      filteredStock,
      categoryBreakdown,
    };
  }, [stock, stockLots, saleAllocations, q, statusFilter, sales]);

  function today() {
    return getLocalDateStr();
  }

  return (
    <div className="space-y-4">
      <Card className="p-3 sm:p-4 rounded-xl border border-border/40 bg-slate-50/80 dark:bg-slate-900/60">
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
          <div>
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
              Search
            </Label>
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Item name, code, brand..."
              className="h-9 rounded-lg text-xs"
            />
          </div>
          <div>
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
              Filter
            </Label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-white dark:bg-slate-800 px-2 text-xs"
            >
              <option value="all">All Items</option>
              <option value="low">Low Stock (≤3)</option>
              <option value="dead">Dead Stock (No Sales)</option>
              <option value="fast">Fast Moving</option>
              <option value="slow">Slow Moving</option>
            </select>
          </div>
          <div className="flex items-end">
            <ExportBtn
              onExport={() => {
                exportRows(
                  a.filteredStock.map((s: any) => ({
                    Code: s.code,
                    Name: s.name,
                    Category: s.category,
                    Brand: s.brand,
                    Qty: s.qty,
                    "Purchase Price": s.purchasePrice,
                    "Selling Price": s.sellingPrice,
                    Value: s.qty * s.purchasePrice,
                    "Days in Stock": s.daysInStock,
                    "Total Sold": s.turnover,
                  })),
                  "Inventory",
                  `BOD_Inventory_${today()}.xlsx`,
                );
              }}
            />
          </div>
        </div>
      </Card>
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        <Kpi label="Stock Items" value={String(stock.length)} icon={Boxes} />
        <Kpi label="Total Qty" value={String(a.totalQty)} icon={PackagePlus} />
        <Kpi label="Stock Value" value={money(a.stockValue)} icon={DollarSign} />
        <Kpi
          label="Low Stock"
          value={String(a.lowStock.length)}
          sub="≤3 units"
          icon={AlertTriangle}
          color="orange"
        />
        <Kpi
          label="Dead Stock"
          value={String(a.deadStock.length)}
          sub="No sales"
          icon={Clock}
          color="red"
        />
      </div>
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        <ChartCard title="Stock Age Distribution" chartColor="#f59e0b">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={a.ageBuckets}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="count" fill="#f59e0b" name="Qty" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Stock by Category" chartColor="#06b6d4">
          {a.categoryBreakdown.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={a.categoryBreakdown}
                  dataKey="qty"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={75}
                >
                  {a.categoryBreakdown.map((_: any, i: number) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <NoData />
          )}
        </ChartCard>
      </div>
      {a.deadStock.length > 0 && (
        <Card className="overflow-hidden p-0 rounded-xl border border-border/50 shadow-sm">
          <div className="px-4 py-2.5 border-b border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-rose-500" />
              <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                Dead Stock — No Sales
              </p>
            </div>
            <span className="inline-flex items-center rounded-full bg-rose-100 dark:bg-rose-900/40 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
              {a.deadStock.length} items
            </span>
          </div>
          <div className="max-h-[50vh] sm:max-h-[60vh] overflow-auto">
            <table className="w-full min-w-[600px] sm:min-w-[800px] text-[11px] sm:text-xs">
              <thead>
                <tr>
                  <Th>Code</Th>
                  <Th>Name</Th>
                  <Th>Category</Th>
                  <Th>Brand</Th>
                  <ThR>Qty</ThR>
                  <ThR>Value</ThR>
                  <ThR>Days in Stock</ThR>
                </tr>
              </thead>
              <tbody>
                {a.deadStock.map((s: any) => (
                  <tr
                    key={s.code}
                    className="border-t border-border/50 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors even:bg-white odd:bg-slate-50/30"
                  >
                    <Td className="font-mono">{s.code}</Td>
                    <Td className="font-medium">{s.name}</Td>
                    <Td>{s.category}</Td>
                    <Td>{s.brand}</Td>
                    <TdR className="font-semibold">{s.qty}</TdR>
                    <TdR>{money(s.qty * s.purchasePrice)}</TdR>
                    <TdR className={s.daysInStock > 60 ? "text-rose-600 font-semibold" : ""}>
                      {s.daysInStock} days
                    </TdR>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {a.lowStock.length > 0 && (
        <Card className="overflow-hidden p-0 rounded-xl border border-border/50 shadow-sm">
          <div className="px-4 py-2.5 border-b border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-500" />
              <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                Low Stock Alert
              </p>
            </div>
            <span className="inline-flex items-center rounded-full bg-amber-100 dark:bg-amber-900/40 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
              {a.lowStock.length} items
            </span>
          </div>
          <div className="max-h-[50vh] sm:max-h-[60vh] overflow-auto">
            <table className="w-full min-w-[600px] sm:min-w-[800px] text-[11px] sm:text-xs">
              <thead>
                <tr>
                  <Th>Code</Th>
                  <Th>Name</Th>
                  <Th>Category</Th>
                  <Th>Brand</Th>
                  <ThR>Qty</ThR>
                  <ThR>Value</ThR>
                </tr>
              </thead>
              <tbody>
                {a.lowStock.map((s: any) => (
                  <tr
                    key={s.code}
                    className="border-t border-border/50 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors even:bg-white odd:bg-slate-50/30"
                  >
                    <Td className="font-mono">{s.code}</Td>
                    <Td className="font-medium">{s.name}</Td>
                    <Td>{s.category}</Td>
                    <Td>{s.brand}</Td>
                    <TdR className={`font-bold ${s.qty <= 1 ? "text-rose-600" : "text-amber-600"}`}>
                      {s.qty}
                    </TdR>
                    <TdR>{money(s.qty * s.purchasePrice)}</TdR>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {a.filteredStock.length > 0 && (
        <DataTable>
          <thead>
            <tr>
              <Th>Code</Th>
              <Th>Name</Th>
              <Th>Category</Th>
              <Th>Brand</Th>
              <ThR>Qty</ThR>
              <ThR>Purchase</ThR>
              <ThR>Selling</ThR>
              <ThR>Value</ThR>
              <ThR>Days</ThR>
              <ThR>Sold</ThR>
            </tr>
          </thead>
          <tbody>
            {a.filteredStock.map((s: any) => (
              <tr
                key={s.code}
                className="border-t border-border/50 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors even:bg-white odd:bg-slate-50/30"
              >
                <Td className="font-mono">{s.code}</Td>
                <Td className="font-medium">{s.name}</Td>
                <Td>{s.category}</Td>
                <Td>{s.brand}</Td>
                <TdR className={`font-semibold ${s.qty === 0 ? "text-rose-600" : ""}`}>{s.qty}</TdR>
                <TdR>{money(s.purchasePrice)}</TdR>
                <TdR>{money(s.sellingPrice)}</TdR>
                <TdR>{money(s.qty * s.purchasePrice)}</TdR>
                <TdR>{s.daysInStock}</TdR>
                <TdR>{s.turnover}</TdR>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
    </div>
  );
}

// ─── TAB 6: VENDOR ANALYTICS ─────────────────────────────────────────────────

function TabVendors({ vendors, vendorTransactions, vendorPayments }: any) {
  const [q, setQ] = useState("");

  const a = useMemo(() => {
    let rows = vendors;
    if (q.trim()) {
      const t = q.trim().toLowerCase();
      rows = rows.filter(
        (v: any) =>
          v.vendorName.toLowerCase().includes(t) ||
          v.vendorCode.toLowerCase().includes(t) ||
          v.vendorType.toLowerCase().includes(t),
      );
    }

    const vendorData = rows
      .map((v: any) => {
        const txns = vendorTransactions.filter((t: any) => t.vendorId === v.id);
        const totalPurchases = txns
          .filter((t: any) => t.transactionType === "PURCHASE")
          .reduce((a: number, t: any) => a + t.debit, 0);
        const totalPayments = txns
          .filter((t: any) => t.transactionType === "PAYMENT")
          .reduce((a: number, t: any) => a + t.credit, 0);
        const totalReturns = txns
          .filter((t: any) => t.transactionType === "PURCHASE_RETURN")
          .reduce((a: number, t: any) => a + t.credit, 0);
        const outstanding = getVendorBalance(v.id);
        const lastTxn =
          txns.length > 0 ? txns[txns.length - 1].transactionDate : v.openingBalanceDate;
        const daysSinceLastTxn = lastTxn
          ? Math.floor((Date.now() - new Date(lastTxn).getTime()) / 86400000)
          : 999;
        return { ...v, totalPurchases, totalPayments, totalReturns, outstanding, daysSinceLastTxn };
      })
      .sort((a: any, b: any) => b.totalPurchases - a.totalPurchases);

    const totalOutstanding = vendorData.reduce((a: number, v: any) => a + v.outstanding, 0);
    const overdueVendors = vendorData.filter(
      (v: any) => v.outstanding > 0 && v.daysSinceLastTxn > 30,
    );
    const overdueAmount = overdueVendors.reduce((a: number, v: any) => a + v.outstanding, 0);

    const aging = [
      { label: "0-30 days", amount: 0, count: 0 },
      { label: "31-60 days", amount: 0, count: 0 },
      { label: "61-90 days", amount: 0, count: 0 },
      { label: "90+ days", amount: 0, count: 0 },
    ];
    for (const v of vendorData) {
      if (v.outstanding <= 0) continue;
      const d = v.daysSinceLastTxn;
      const bucket = d <= 30 ? 0 : d <= 60 ? 1 : d <= 90 ? 2 : 3;
      aging[bucket]!.amount += v.outstanding;
      aging[bucket]!.count++;
    }

    const typeMap = new Map<
      string,
      { count: number; totalPurchases: number; outstanding: number }
    >();
    for (const v of vendorData) {
      const e = typeMap.get(v.vendorType) || { count: 0, totalPurchases: 0, outstanding: 0 };
      e.count++;
      e.totalPurchases += v.totalPurchases;
      e.outstanding += v.outstanding;
      typeMap.set(v.vendorType, e);
    }
    const typeBreakdown = Array.from(typeMap.entries()).map(([name, v]) => ({ name, ...v }));

    const paymentMethodMap = new Map<string, number>();
    for (const p of vendorPayments) {
      const m = p.paymentMethod || "Cash";
      paymentMethodMap.set(m, (paymentMethodMap.get(m) || 0) + p.amount);
    }
    const paymentBreakdown = Array.from(paymentMethodMap.entries()).map(([name, value]) => ({
      name,
      value,
    }));

    return {
      vendorData,
      totalOutstanding,
      overdueVendors,
      overdueAmount,
      aging,
      typeBreakdown,
      paymentBreakdown,
    };
  }, [vendors, vendorTransactions, vendorPayments, q]);

  function today() {
    return getLocalDateStr();
  }

  return (
    <div className="space-y-4">
      <Card className="p-3 sm:p-4 rounded-xl border border-border/40 bg-slate-50/80 dark:bg-slate-900/60">
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
          <div>
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
              Search
            </Label>
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Vendor name, code, type..."
              className="h-9 rounded-lg text-xs"
            />
          </div>
          <div className="flex items-end">
            <ExportBtn
              onExport={() => {
                exportRows(
                  a.vendorData.map((v: any) => ({
                    Code: v.vendorCode,
                    Name: v.vendorName,
                    Type: v.vendorType,
                    PAN: v.pan,
                    "Total Purchases": v.totalPurchases,
                    "Total Payments": v.totalPayments,
                    Returns: v.totalReturns,
                    Outstanding: v.outstanding,
                    "Days Since Activity": v.daysSinceLastTxn,
                  })),
                  "Vendor Analytics",
                  `BOD_VendorAnalytics_${today()}.xlsx`,
                );
              }}
            />
          </div>
        </div>
      </Card>
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 lg:grid-cols-4">
        <Kpi label="Total Vendors" value={String(a.vendorData.length)} icon={Users} />
        <Kpi
          label="Total Outstanding"
          value={money(a.totalOutstanding)}
          icon={DollarSign}
          color={a.totalOutstanding > 0 ? "red" : "green"}
        />
        <Kpi
          label="Overdue Vendors"
          value={String(a.overdueVendors.length)}
          sub={money(a.overdueAmount)}
          icon={AlertTriangle}
          color="red"
        />
        <Kpi
          label="Total Purchases"
          value={money(a.vendorData.reduce((a: number, v: any) => a + v.totalPurchases, 0))}
          icon={PackagePlus}
        />
      </div>
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        <ChartCard title="Payment Aging (Outstanding by Days)" chartColor="#f43f5e">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={a.aging}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip
                content={
                  <CustomTooltip
                    formatter={(v: number, name: string) => (name === "amount" ? money(v) : v)}
                  />
                }
              />
              <Legend />
              <Bar dataKey="amount" fill="#f43f5e" name="Amount" radius={[4, 4, 0, 0]} />
              <Bar dataKey="count" fill="#8b5cf6" name="Vendors" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Vendors by Type" chartColor="#8b5cf6">
          {a.typeBreakdown.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={a.typeBreakdown}
                  dataKey="totalPurchases"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={75}
                >
                  {a.typeBreakdown.map((_: any, i: number) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip content={<CustomTooltip formatter={(v: number) => money(v)} />} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <NoData />
          )}
        </ChartCard>
      </div>
      {a.paymentBreakdown.length > 0 && (
        <ChartCard title="Vendor Payments by Method" chartColor="#10b981">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={a.paymentBreakdown}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip content={<CustomTooltip formatter={(v: number) => money(v)} />} />
              <Bar dataKey="value" fill="#10b981" name="Amount" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      )}
      <DataTable>
        <thead>
          <tr>
            <Th className="sticky left-0 z-20">Code</Th>
            <Th>Name</Th>
            <Th>Type</Th>
            <ThR>Purchases</ThR>
            <ThR>Payments</ThR>
            <ThR>Returns</ThR>
            <ThR>Outstanding</ThR>
            <ThR>Days</ThR>
          </tr>
        </thead>
        <tbody>
          {a.vendorData.map((v: any) => (
            <tr
              key={v.id}
              className="border-t border-border/50 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors even:bg-white odd:bg-slate-50/30"
            >
              <Td className="font-mono sticky left-0 bg-white dark:bg-slate-950">{v.vendorCode}</Td>
              <Td className="font-medium bg-white dark:bg-slate-950">{v.vendorName}</Td>
              <Td>
                <Badge variant="outline" className="text-[10px]">
                  {v.vendorType}
                </Badge>
              </Td>
              <TdR>{money(v.totalPurchases)}</TdR>
              <TdR>{money(v.totalPayments)}</TdR>
              <TdR>{v.totalReturns > 0 ? money(v.totalReturns) : "-"}</TdR>
              <TdR className={v.outstanding > 0 ? "text-rose-600 font-semibold" : ""}>
                {money(v.outstanding)}
              </TdR>
              <TdR>{v.daysSinceLastTxn}d</TdR>
            </tr>
          ))}
          {a.vendorData.length === 0 && (
            <tr>
              <Td colSpan={8}>
                <NoData msg="No vendors found." />
              </Td>
            </tr>
          )}
        </tbody>
      </DataTable>
    </div>
  );
}

// ─── TAB 7: CASH FLOW ─────────────────────────────────────────────────────────

function TabCashFlow({ sales, salesHeaders, purchaseHeaders, vendorPayments }: any) {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const a = useMemo(() => {
    let sFiltered: any[];
    if (salesHeaders && salesHeaders.length > 0) {
      sFiltered = salesHeaders;
    } else {
      const seen = new Set<string>();
      sFiltered = [];
      for (const s of sales) {
        if (!seen.has(s.invoiceNo)) {
          seen.add(s.invoiceNo);
          sFiltered.push(s);
        }
      }
    }
    let pFiltered = purchaseHeaders || [];
    let vpFiltered = vendorPayments || [];
    if (dateFrom) {
      sFiltered = sFiltered.filter((s: any) => cleanDate(s.date) >= dateFrom);
      pFiltered = pFiltered.filter((p: any) => cleanDate(p.date) >= dateFrom);
      vpFiltered = vpFiltered.filter((p: any) => cleanDate(p.paymentDate) >= dateFrom);
    }
    if (dateTo) {
      sFiltered = sFiltered.filter((s: any) => cleanDate(s.date) <= dateTo);
      pFiltered = pFiltered.filter((p: any) => cleanDate(p.date) <= dateTo);
      vpFiltered = vpFiltered.filter((p: any) => cleanDate(p.paymentDate) <= dateTo);
    }

    const totalInflows = sFiltered.reduce((a: number, s: any) => a + Number(s.paidAmount || 0), 0);
    const totalOutflows = vpFiltered.reduce((a: number, p: any) => a + Number(p.amount || 0), 0);
    const netCashFlow = totalInflows - totalOutflows;

    const monthlyMap = new Map<string, { inflow: number; outflow: number }>();
    for (const s of sFiltered) {
      const m = cleanDate(s.date).slice(0, 7);
      if (m) {
        const e = monthlyMap.get(m) || { inflow: 0, outflow: 0 };
        e.inflow += Number(s.paidAmount || 0);
        monthlyMap.set(m, e);
      }
    }
    for (const p of vpFiltered) {
      const m = cleanDate(p.paymentDate).slice(0, 7);
      if (m) {
        const e = monthlyMap.get(m) || { inflow: 0, outflow: 0 };
        e.outflow += Number(p.amount || 0);
        monthlyMap.set(m, e);
      }
    }
    const monthlyFlow = Array.from(monthlyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([m, v]) => ({
        month: m,
        inflow: v.inflow,
        outflow: v.outflow,
        net: v.inflow - v.outflow,
      }));

    const methodMap = new Map<string, number>();
    for (const s of sFiltered) {
      const m = s.paymentMethod || "Cash";
      methodMap.set(m, (methodMap.get(m) || 0) + Number(s.paidAmount || 0));
    }
    const paymentBreakdown = Array.from(methodMap.entries()).map(([name, value]) => ({
      name,
      value,
    }));

    const receivables = sFiltered
      .filter((s: any) => Number(s.remaining || 0) > 0)
      .reduce((a: number, s: any) => a + Number(s.remaining || 0), 0);
    const payables = pFiltered
      .filter((p: any) => Number(p.remainingBalance || 0) > 0)
      .reduce((a: number, p: any) => a + Number(p.remainingBalance || 0), 0);

    return {
      totalInflows,
      totalOutflows,
      netCashFlow,
      monthlyFlow,
      paymentBreakdown,
      receivables,
      payables,
    };
  }, [sales, salesHeaders, purchaseHeaders, vendorPayments, dateFrom, dateTo]);

  function today() {
    return getLocalDateStr();
  }

  const netWorkingCapital = a.receivables - a.payables;

  return (
    <div className="space-y-4">
      <Card className="p-3 sm:p-4 rounded-xl border border-border/40 bg-slate-50/80 dark:bg-slate-900/60">
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
          <div>
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
              From
            </Label>
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-9 rounded-lg text-xs"
            />
          </div>
          <div>
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
              To
            </Label>
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-9 rounded-lg text-xs"
            />
          </div>
          <div className="flex items-end">
            <ExportBtn
              onExport={() => {
                exportRows(
                  a.monthlyFlow.map((m) => ({
                    Month: m.month,
                    Inflow: m.inflow,
                    Outflow: m.outflow,
                    Net: m.net,
                  })),
                  "Cash Flow",
                  `BOD_CashFlow_${today()}.xlsx`,
                );
              }}
            />
          </div>
        </div>
      </Card>
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 lg:grid-cols-4">
        <Kpi
          label="Total Inflows"
          value={money(a.totalInflows)}
          sub="Cash received"
          icon={ArrowUpRight}
          color="green"
        />
        <Kpi
          label="Total Outflows"
          value={money(a.totalOutflows)}
          sub="Cash paid"
          icon={ArrowDownRight}
          color="red"
        />
        <Kpi
          label="Net Cash Flow"
          value={money(a.netCashFlow)}
          icon={Wallet}
          color={a.netCashFlow >= 0 ? "green" : "red"}
        />
        <Kpi
          label="Outstanding"
          value={money(a.receivables)}
          sub={`Payables: ${money(a.payables)}`}
          icon={CreditCard}
        />
      </div>
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        <ChartCard title="Monthly Cash Inflow vs Outflow" chartColor="#3b82f6">
          {a.monthlyFlow.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <ComposedChart data={a.monthlyFlow}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip content={<CustomTooltip formatter={(v: number) => money(v)} />} />
                <Legend />
                <Bar dataKey="inflow" fill="#10b981" name="Inflow (Sales)" radius={[4, 4, 0, 0]} />
                <Bar
                  dataKey="outflow"
                  fill="#f43f5e"
                  name="Outflow (Purchases)"
                  radius={[4, 4, 0, 0]}
                />
                <Line
                  type="monotone"
                  dataKey="net"
                  stroke="#3b82f6"
                  strokeWidth={2.5}
                  dot={false}
                  name="Net"
                />
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <NoData />
          )}
        </ChartCard>
        <ChartCard title="Sales Payment Methods" chartColor="#8b5cf6">
          {a.paymentBreakdown.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={a.paymentBreakdown}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={75}
                >
                  {a.paymentBreakdown.map((_: any, i: number) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip content={<CustomTooltip formatter={(v: number) => money(v)} />} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <NoData />
          )}
        </ChartCard>
      </div>
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        <Card className="p-4 rounded-xl border border-border/40">
          <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Receivables vs Payables
          </p>
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-emerald-600 font-medium">Receivables (Credit Sales)</span>
                <span className="font-semibold">{money(a.receivables)}</span>
              </div>
              <div className="h-4 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-4 rounded-full bg-gradient-to-r from-emerald-500 to-emerald-400 flex items-center justify-end pr-2"
                  style={{
                    width: `${Math.min((a.receivables / Math.max(a.receivables + a.payables, 1)) * 100, 100)}%`,
                  }}
                >
                  {a.receivables > 0 && (
                    <span className="text-[10px] font-semibold text-white">
                      {money(a.receivables)}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-rose-600 font-medium">Payables (Outstanding)</span>
                <span className="font-semibold">{money(a.payables)}</span>
              </div>
              <div className="h-4 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-4 rounded-full bg-gradient-to-r from-rose-500 to-rose-400 flex items-center justify-end pr-2"
                  style={{
                    width: `${Math.min((a.payables / Math.max(a.receivables + a.payables, 1)) * 100, 100)}%`,
                  }}
                >
                  {a.payables > 0 && (
                    <span className="text-[10px] font-semibold text-white">
                      {money(a.payables)}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="pt-2 border-t border-border/40">
              <div className="flex justify-between items-center text-xs">
                <span className="text-muted-foreground font-medium">Net Working Capital</span>
                <span
                  className={`font-bold ${netWorkingCapital >= 0 ? "text-emerald-600" : "text-rose-600"}`}
                >
                  {money(netWorkingCapital)}
                </span>
              </div>
            </div>
          </div>
        </Card>
        {a.monthlyFlow.length > 0 && (
          <DataTable minWidth="min-w-0 sm:min-w-[600px]">
            <thead>
              <tr>
                <Th>Month</Th>
                <ThR>Inflow</ThR>
                <ThR>Outflow</ThR>
                <ThR>Net</ThR>
              </tr>
            </thead>
            <tbody>
              {a.monthlyFlow.map((m) => (
                <tr
                  key={m.month}
                  className="border-t border-border/50 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors even:bg-white odd:bg-slate-50/30"
                >
                  <Td className="font-medium">{m.month}</Td>
                  <TdR className="text-emerald-600">{money(m.inflow)}</TdR>
                  <TdR className="text-rose-600">{money(m.outflow)}</TdR>
                  <TdR
                    className={
                      m.net >= 0 ? "text-emerald-600 font-semibold" : "text-rose-600 font-semibold"
                    }
                  >
                    {money(m.net)}
                  </TdR>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-border font-semibold bg-slate-100 dark:bg-slate-800">
                <Td>Total</Td>
                <TdR>{money(a.totalInflows)}</TdR>
                <TdR>{money(a.totalOutflows)}</TdR>
                <TdR className={a.netCashFlow >= 0 ? "text-emerald-600" : "text-rose-600"}>
                  {money(a.netCashFlow)}
                </TdR>
              </tr>
            </tfoot>
          </DataTable>
        )}
      </div>
    </div>
  );
}

// ─── TAB 8: STORE COMPARISON ──────────────────────────────────────────────────

function TabStores({ stock, sales, salesHeaders, purchaseHeaders, stockLots, saleAllocations, vendors }: any) {
  const stores = useMemo(() => {
    const storeMap = new Map<
      string,
      {
        name: string;
        stockItems: number;
        stockQty: number;
        stockValue: number;
        sales: number;
        salesCount: number;
        purchases: number;
        vat: number;
        vendorCount: number;
        payable: number;
        profit: number;
        avgSaleValue: number;
        cogs: number;
        paid: number;
        remaining: number;
      }
    >();
    for (const [id, name] of Object.entries(LOCATION_LABELS)) {
      if (id === WAREHOUSE_ID) continue;
      storeMap.set(id, {
        name,
        stockItems: 0,
        stockQty: 0,
        stockValue: 0,
        sales: 0,
        salesCount: 0,
        purchases: 0,
        vat: 0,
        vendorCount: 0,
        payable: 0,
        profit: 0,
        avgSaleValue: 0,
        cogs: 0,
        paid: 0,
        remaining: 0,
      });
    }
    for (const s of stock || []) {
      const st = storeMap.get(s.storeId || "");
      if (st) {
        st.stockItems++;
        st.stockQty += s.qty;
      }
    }
    for (const l of stockLots || []) {
      const st = storeMap.get(l.storeId || "");
      if (st && l.qty > 0) st.stockValue += l.qty * l.purchasePrice;
    }

    if (salesHeaders && salesHeaders.length > 0) {
      for (const h of salesHeaders) {
        const st = storeMap.get(h.storeId || "");
        if (st) {
          st.sales += Number(h.grandTotal || 0);
          st.salesCount++;
          st.paid += Number(h.paidAmount || 0);
          st.remaining += Number(h.remaining || 0);
        }
      }
      for (const s of sales || []) {
        const st = storeMap.get(s.storeId || "");
        if (st) {
          st.vat += Number(s.vat || 0);
        }
        const allocs = (saleAllocations || []).filter((al: any) => al.saleId === s.id);
        let cost = 0;
        if (allocs.length > 0) {
          cost = allocs.reduce(
            (c: number, al: any) =>
              c + al.qtyTaken * (stockLots.find((l: any) => l.id === al.lotId)?.purchasePrice || 0),
            0,
          );
        } else {
          const item = (stock || []).find((it: any) => it.code === s.itemCode);
          cost = (item?.purchasePrice || 0) * (s.qty || 1);
        }
        if (st) st.cogs += cost;
      }
    } else {
      for (const s of sales || []) {
        const st = storeMap.get(s.storeId || "");
        if (st) {
          st.sales += Number(s.total || s.amount || 0);
          st.salesCount++;
          st.vat += Number(s.vat || 0);
        }
        const allocs = (saleAllocations || []).filter((al: any) => al.saleId === s.id);
        let cost = 0;
        if (allocs.length > 0) {
          cost = allocs.reduce(
            (c: number, al: any) =>
              c + al.qtyTaken * (stockLots.find((l: any) => l.id === al.lotId)?.purchasePrice || 0),
            0,
          );
        } else {
          const item = (stock || []).find((it: any) => it.code === s.itemCode);
          cost = (item?.purchasePrice || 0) * (s.qty || 1);
        }
        if (st) st.cogs += cost;
      }
    }

    for (const p of purchaseHeaders || []) {
      const st = storeMap.get(p.storeId || "");
      if (st) {
        st.purchases += Number(p.grandTotal || 0);
        st.payable += Number(p.remainingBalance || 0);
      }
    }

    const vendorStoreMap = new Map<string, Set<string>>();
    for (const v of vendors || []) {
      if (v.storeId) {
        if (!vendorStoreMap.has(v.storeId)) vendorStoreMap.set(v.storeId, new Set());
        vendorStoreMap.get(v.storeId)!.add(v.id);
      }
    }
    for (const [storeId, ids] of vendorStoreMap) {
      const st = storeMap.get(storeId);
      if (st) st.vendorCount = ids.size;
    }
    for (const [, st] of storeMap) {
      st.profit = st.sales - st.cogs;
      st.avgSaleValue = st.salesCount > 0 ? st.sales / st.salesCount : 0;
    }
    return Array.from(storeMap.values());
  }, [stock, sales, salesHeaders, purchaseHeaders, stockLots, saleAllocations, vendors]);

  const g = useMemo(() => {
    const total = stores.reduce(
      (a, s) => ({
        stockItems: a.stockItems + s.stockItems,
        stockQty: a.stockQty + s.stockQty,
        stockValue: a.stockValue + s.stockValue,
        sales: a.sales + s.sales,
        purchases: a.purchases + s.purchases,
        vat: a.vat + s.vat,
        vendorCount: a.vendorCount + s.vendorCount,
        profit: a.profit + s.profit,
        salesCount: a.salesCount + s.salesCount,
      }),
      {
        stockItems: 0,
        stockQty: 0,
        stockValue: 0,
        sales: 0,
        purchases: 0,
        vat: 0,
        vendorCount: 0,
        profit: 0,
        salesCount: 0,
      },
    );
    return total;
  }, [stores]);

  function today() {
    return getLocalDateStr();
  }

  const bestStore =
    stores.length > 0 ? [...stores].sort((a: any, b: any) => b.sales - a.sales)[0] : null;
  const mostProfitable =
    stores.length > 0 ? [...stores].sort((a: any, b: any) => b.profit - a.profit)[0] : null;
  const highestAvg =
    stores.length > 0
      ? [...stores].sort((a: any, b: any) => b.avgSaleValue - a.avgSaleValue)[0]
      : null;

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <ExportBtn
          onExport={() => {
            exportRows(
              [
                ...stores.map((s) => ({
                  Store: s.name,
                  "Stock Items": s.stockItems,
                  "Stock Qty": s.stockQty,
                  "Stock Value": s.stockValue,
                  Sales: s.sales,
                  Purchases: s.purchases,
                  Profit: s.profit,
                  VAT: s.vat,
                  "Avg Sale": s.avgSaleValue,
                  Vendors: s.vendorCount,
                })),
                {
                  Store: "GRAND TOTAL",
                  "Stock Items": g.stockItems,
                  "Stock Qty": g.stockQty,
                  "Stock Value": g.stockValue,
                  Sales: g.sales,
                  Purchases: g.purchases,
                  Profit: g.profit,
                  VAT: g.vat,
                  "Avg Sale": g.salesCount > 0 ? g.sales / g.salesCount : 0,
                  Vendors: g.vendorCount,
                },
              ],
              "Store Comparison",
              `BOD_StoreComparison_${today()}.xlsx`,
            );
          }}
        />
      </div>
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        <ChartCard title="Sales by Store" chartColor="#3b82f6">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={stores}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip content={<CustomTooltip formatter={(v: number) => money(v)} />} />
              <Legend />
              <Bar dataKey="sales" fill="#3b82f6" name="Sales" radius={[4, 4, 0, 0]} />
              <Bar dataKey="purchases" fill="#10b981" name="Purchases" radius={[4, 4, 0, 0]} />
              <Bar dataKey="profit" fill="#f59e0b" name="Profit" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Stock Value Distribution" chartColor="#8b5cf6">
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie
                data={stores}
                dataKey="stockValue"
                nameKey="name"
                cx="50%"
                cy="50%"
                outerRadius={75}
              >
                {stores.map((_: any, i: number) => (
                  <Cell key={i} fill={STORE_COLORS[i % STORE_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip content={<CustomTooltip formatter={(v: number) => money(v)} />} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
      <DataTable>
        <thead>
          <tr>
            <Th className="sticky left-0 z-20">Store</Th>
            <ThR>Stock Items</ThR>
            <ThR>Stock Qty</ThR>
            <ThR>Stock Value</ThR>
            <ThR>Sales</ThR>
            <ThR>Purchases</ThR>
            <ThR>Profit</ThR>
            <ThR>Avg Sale</ThR>
            <ThR>VAT</ThR>
            <ThR>Vendors</ThR>
          </tr>
        </thead>
        <tbody>
          {stores.map((s) => (
            <tr
              key={s.name}
              className="border-t border-border/50 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors even:bg-white odd:bg-slate-50/30"
            >
              <Td className="font-medium sticky left-0 bg-white dark:bg-slate-950">{s.name}</Td>
              <TdR>{s.stockItems}</TdR>
              <TdR>{s.stockQty}</TdR>
              <TdR>{money(s.stockValue)}</TdR>
              <TdR className="font-semibold">{money(s.sales)}</TdR>
              <TdR>{money(s.purchases)}</TdR>
              <TdR
                className={
                  s.profit >= 0 ? "text-emerald-600 font-semibold" : "text-rose-600 font-semibold"
                }
              >
                {money(s.profit)}
              </TdR>
              <TdR>{money(s.avgSaleValue)}</TdR>
              <TdR>{money(s.vat)}</TdR>
              <TdR>{s.vendorCount}</TdR>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-border font-semibold bg-slate-100 dark:bg-slate-800">
            <Td className="sticky left-0 bg-slate-100 dark:bg-slate-800">Grand Total</Td>
            <TdR>{g.stockItems}</TdR>
            <TdR>{g.stockQty}</TdR>
            <TdR>{money(g.stockValue)}</TdR>
            <TdR>{money(g.sales)}</TdR>
            <TdR>{money(g.purchases)}</TdR>
            <TdR className={g.profit >= 0 ? "text-emerald-600" : "text-rose-600"}>
              {money(g.profit)}
            </TdR>
            <TdR>{g.salesCount > 0 ? money(g.sales / g.salesCount) : "0.00"}</TdR>
            <TdR>{money(g.vat)}</TdR>
            <TdR>{g.vendorCount}</TdR>
          </tr>
        </tfoot>
      </DataTable>
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-3">
        <div className="rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 p-5 text-white relative overflow-hidden">
          <ShoppingBag className="absolute top-3 right-3 size-8 opacity-20" />
          <p className="text-[10px] uppercase tracking-wider font-semibold text-white/70 mb-2">
            Best Performing Store
          </p>
          {bestStore ? (
            <div>
              <p className="text-xl font-bold">{bestStore.name}</p>
              <p className="text-sm text-white/80 mt-1">
                Sales: {money(bestStore.sales)} | Profit: {money(bestStore.profit)} | Margin:{" "}
                {bestStore.sales > 0 ? ((bestStore.profit / bestStore.sales) * 100).toFixed(1) : 0}%
              </p>
            </div>
          ) : null}
        </div>
        <div className="rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-600 p-5 text-white relative overflow-hidden">
          <TrendingUp className="absolute top-3 right-3 size-8 opacity-20" />
          <p className="text-[10px] uppercase tracking-wider font-semibold text-white/70 mb-2">
            Most Profitable Store
          </p>
          {mostProfitable ? (
            <div>
              <p className="text-xl font-bold">{mostProfitable.name}</p>
              <p className="text-sm text-white/80 mt-1">
                Profit: {money(mostProfitable.profit)} | Margin:{" "}
                {mostProfitable.sales > 0
                  ? ((mostProfitable.profit / mostProfitable.sales) * 100).toFixed(1)
                  : 0}
                %
              </p>
            </div>
          ) : null}
        </div>
        <div className="rounded-xl bg-gradient-to-br from-amber-500 to-amber-600 p-5 text-white relative overflow-hidden">
          <Target className="absolute top-3 right-3 size-8 opacity-20" />
          <p className="text-[10px] uppercase tracking-wider font-semibold text-white/70 mb-2">
            Highest Avg Sale
          </p>
          {highestAvg ? (
            <div>
              <p className="text-xl font-bold">{highestAvg.name}</p>
              <p className="text-sm text-white/80 mt-1">
                Avg: {money(highestAvg.avgSaleValue)} | Invoices: {highestAvg.salesCount}
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
