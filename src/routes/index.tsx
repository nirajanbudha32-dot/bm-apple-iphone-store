import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { BarChart3, Boxes, History, LogOut, PackageCheck, PackageMinus, PackagePlus, ReceiptText, RotateCcw, Shield, ShieldAlert, TrendingUp, Truck, Users, LayoutDashboard, BookOpen, CreditCard, FileText, Building2, Warehouse, ArrowRightLeft } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StockManager } from "@/components/StockManager";
import { SalesRegister } from "@/components/SalesRegister";
import { StockSummary } from "@/components/StockSummary";
import { StockOutSummary } from "@/components/StockOutSummary";
import { StockInSummary } from "@/components/StockInSummary";
import { PurchaseManager } from "@/components/PurchaseManager";
import { UserManager } from "@/components/UserManager";
import { LotStockReport } from "@/components/LotStockReport";
import { LotHistory } from "@/components/LotHistory";
import { StockAdjustments } from "@/components/StockAdjustments";
import { ProfitReport } from "@/components/ProfitReport";
import { SalesReturns } from "@/components/SalesReturns";
import { VendorMaster } from "@/components/VendorMaster";
import { VendorDashboard } from "@/components/VendorDashboard";
import { VendorLedger } from "@/components/VendorLedger";
import { VendorPayments } from "@/components/VendorPayments";
import { PurchaseReturns } from "@/components/PurchaseReturns";
import { VendorReports } from "@/components/VendorReports";
import { StoreSwitcher } from "@/components/StoreSwitcher";
import { StoreManager } from "@/components/StoreManager";
import { CrossStoreSummary } from "@/components/CrossStoreSummary";
import { WarehouseView } from "@/components/WarehouseView";
import { AboutPage } from "@/components/AboutPage";
import { TransferHistory } from "@/components/TransferHistory";
import { BodDashboard } from "@/components/BodDashboard";
import { GrnBillingHub } from "@/components/GrnBillingHub";
import { StoreProvider, useStoreContext } from "@/lib/store-context";
import { setCurrentStoreIdForStore } from "@/lib/store";
import { useAuth, AUTH_ENABLED } from "@/lib/auth";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "BM Apple Iphone Store" },
      {
        name: "description",
        content:
          "Manage store inventory and record sales with auto invoice numbers, 13% VAT and Excel export.",
      },
      { property: "og:title", content: "BM Apple Iphone Store Stock Management V1" },
      {
        property: "og:description",
        content:
          "Stock management and sales register with auto invoice numbering, 13% VAT and Excel export.",
      },
    ],
  }),
  component: Index,
});

function IndexInner() {
  const { user, profile, loading, signOut } = useAuth();
  const { currentStoreId, currentStore, isAdmin, isBod } = useStoreContext();
  const navigate = useNavigate();
  const [userManagerOpen, setUserManagerOpen] = useState(false);
  const [storeManagerOpen, setStoreManagerOpen] = useState(false);
  const [vendorSubTab, setVendorSubTab] = useState("dashboard");

  useEffect(() => {
    setCurrentStoreIdForStore(currentStoreId);
  }, [currentStoreId]);

  useEffect(() => {
    if (AUTH_ENABLED && !loading && !user) {
      navigate({ to: "/login" });
    }
  }, [loading, user, navigate]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    );
  }

  if (!user) return null;

  const roleLabel = profile?.role === "admin" ? "Admin" : profile?.role === "bod" ? "BOD" : "Salesman";

  return (
    <main className="mx-auto max-w-7xl px-3 py-4 pb-16 sm:px-6 sm:py-8">
      <header className="mb-6 flex flex-col gap-3 border-b border-border/60 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <img src="/bm-logo.jpeg" alt="BM Store" className="h-10 w-10 sm:h-12 sm:w-12 rounded-full" />
          <div>
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{currentStore ? currentStore.name : "All Stores"}</h1>
            <p className="text-xs text-muted-foreground sm:text-sm">
              {currentStore ? currentStore.name : "All Stores"} — Stock management &amp; sales register
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
          <StoreSwitcher />
          {AUTH_ENABLED && (
            <div className="flex items-center gap-2">
              <span className="max-w-[140px] truncate text-xs text-muted-foreground sm:max-w-none sm:text-sm" title={user.email || ""}>
                {user.email}
              </span>
              <Badge variant={isAdmin ? "default" : isBod ? "default" : "secondary"} className="capitalize text-xs">
                {roleLabel}
              </Badge>
            </div>
          )}
          <div className="flex items-center gap-2">
            {isAdmin && (
              <Button variant="outline" size="sm" onClick={() => setStoreManagerOpen(true)} className="h-8 text-xs sm:h-9 sm:text-sm">
                <Building2 className="mr-1 size-3.5 sm:size-4" /> Stores
              </Button>
            )}
            {isAdmin && (
              <Button variant="outline" size="sm" onClick={() => setUserManagerOpen(true)} className="h-8 text-xs sm:h-9 sm:text-sm">
                <Users className="mr-1 size-3.5 sm:size-4" /> Users
              </Button>
            )}
            {AUTH_ENABLED && (
              <Button variant="ghost" size="sm" onClick={signOut} className="h-8 text-xs sm:h-9 sm:text-sm">
                <LogOut className="mr-1 size-3.5 sm:size-4" /> Logout
              </Button>
            )}
          </div>
        </div>
      </header>

      {isBod ? (
        <Tabs defaultValue="bod-dashboard">
          <TabsList className="mb-6 flex h-10 w-full overflow-x-auto overflow-y-hidden p-1 sm:w-auto sm:flex-nowrap">
            <TabsTrigger value="bod-dashboard" className="py-2 text-xs sm:py-1.5 sm:text-sm">
              <LayoutDashboard className="mr-1.5 size-3.5 sm:size-4" /> BOD Dashboard
            </TabsTrigger>
            <TabsTrigger value="vendors" className="py-2 text-xs sm:py-1.5 sm:text-sm">
              <Truck className="mr-1.5 size-3.5 sm:size-4" /> Vendors
            </TabsTrigger>
          </TabsList>
          <TabsContent value="bod-dashboard">
            <BodDashboard />
          </TabsContent>
          <TabsContent value="vendors">
            <VendorSection vendorSubTab={vendorSubTab} setVendorSubTab={setVendorSubTab} />
          </TabsContent>
        </Tabs>
      ) : (
        <Tabs defaultValue="sales">
          <TabsList className="no-scrollbar-thin mb-6 flex h-10 w-full justify-start overflow-x-auto overflow-y-hidden rounded-xl border border-border/60 bg-muted/60 p-1 backdrop-blur-sm sm:flex-nowrap">
            {isAdmin && (
              <TabsTrigger value="crossstore" className="py-2 text-xs sm:py-1.5 sm:text-sm">
                <Building2 className="mr-1.5 size-3.5 sm:size-4" /> All Stores
              </TabsTrigger>
            )}
            <TabsTrigger value="sales" className="py-2 text-xs sm:py-1.5 sm:text-sm">
              <ReceiptText className="mr-1.5 size-3.5 sm:size-4" /> Sales
            </TabsTrigger>
            <TabsTrigger value="purchases" className="py-2 text-xs sm:py-1.5 sm:text-sm">
              <PackagePlus className="mr-1.5 size-3.5 sm:size-4" /> Purchases
            </TabsTrigger>
            <TabsTrigger value="grn-billing" className="py-2 text-xs sm:py-1.5 sm:text-sm">
              <PackageCheck className="mr-1.5 size-3.5 sm:size-4" /> GRN &amp; VAT Bills
            </TabsTrigger>
            <TabsTrigger value="stock" className="py-2 text-xs sm:py-1.5 sm:text-sm">
              <Boxes className="mr-1.5 size-3.5 sm:size-4" /> Stock
            </TabsTrigger>
            {isAdmin && (
              <TabsTrigger value="stockin" className="py-2 text-xs sm:py-1.5 sm:text-sm">
                <PackageMinus className="mr-1.5 size-3.5 sm:size-4" /> Stock In
              </TabsTrigger>
            )}
            {isAdmin && (
              <TabsTrigger value="stockout" className="py-2 text-xs sm:py-1.5 sm:text-sm">
                <Truck className="mr-1.5 size-3.5 sm:size-4" /> Stock Out
              </TabsTrigger>
            )}
            {isAdmin && (
              <TabsTrigger value="lots" className="py-2 text-xs sm:py-1.5 sm:text-sm">
                <Boxes className="mr-1.5 size-3.5 sm:size-4" /> Lot Report
              </TabsTrigger>
            )}
            {isAdmin && (
              <TabsTrigger value="lothistory" className="py-2 text-xs sm:py-1.5 sm:text-sm">
                <History className="mr-1.5 size-3.5 sm:size-4" /> Lot History
              </TabsTrigger>
            )}
            {isAdmin && (
              <TabsTrigger value="adjustments" className="py-2 text-xs sm:py-1.5 sm:text-sm">
                <ShieldAlert className="mr-1.5 size-3.5 sm:size-4" /> Adjustments
              </TabsTrigger>
            )}
            {isAdmin && (
              <TabsTrigger value="profit" className="py-2 text-xs sm:py-1.5 sm:text-sm">
                <TrendingUp className="mr-1.5 size-3.5 sm:size-4" /> Profit
              </TabsTrigger>
            )}
            {isAdmin && (
              <TabsTrigger value="returns" className="py-2 text-xs sm:py-1.5 sm:text-sm">
                <RotateCcw className="mr-1.5 size-3.5 sm:size-4" /> Returns
              </TabsTrigger>
            )}
            {isAdmin && (
              <TabsTrigger value="summary" className="py-2 text-xs sm:py-1.5 sm:text-sm">
                <BarChart3 className="mr-1.5 size-3.5 sm:size-4" /> Summary
              </TabsTrigger>
            )}
            {isAdmin && (
              <TabsTrigger value="vendors" className="py-2 text-xs sm:py-1.5 sm:text-sm">
                <Truck className="mr-1.5 size-3.5 sm:size-4" /> Vendors
              </TabsTrigger>
            )}
            <TabsTrigger value="transfers" className="py-2 text-xs sm:py-1.5 sm:text-sm">
              <ArrowRightLeft className="mr-1.5 size-3.5 sm:size-4" /> Transfers
            </TabsTrigger>
            {isAdmin && (
              <TabsTrigger value="warehouse" className="py-2 text-xs sm:py-1.5 sm:text-sm">
                <Warehouse className="mr-1.5 size-3.5 sm:size-4" /> Warehouse
              </TabsTrigger>
            )}
            <TabsTrigger value="about" className="py-2 text-xs sm:py-1.5 sm:text-sm">
              <Shield className="mr-1.5 size-3.5 sm:size-4" /> About
            </TabsTrigger>
          </TabsList>

        {isAdmin && (
          <TabsContent value="crossstore">
            <CrossStoreSummary />
          </TabsContent>
        )}
        <TabsContent value="sales">
          <SalesRegister />
        </TabsContent>
        <TabsContent value="purchases">
          <PurchaseManager />
        </TabsContent>
        <TabsContent value="grn-billing">
          <GrnBillingHub />
        </TabsContent>
        <TabsContent value="stock">
          <StockManager role={isAdmin ? "admin" : "salesman"} />
        </TabsContent>
        {isAdmin && (
          <TabsContent value="stockout">
            <StockOutSummary />
          </TabsContent>
        )}
        {isAdmin && (
          <TabsContent value="stockin">
            <StockInSummary />
          </TabsContent>
        )}
        {isAdmin && (
          <TabsContent value="lots">
            <LotStockReport />
          </TabsContent>
        )}
        {isAdmin && (
          <TabsContent value="lothistory">
            <LotHistory />
          </TabsContent>
        )}
        {isAdmin && (
          <TabsContent value="adjustments">
            <StockAdjustments />
          </TabsContent>
        )}
        {isAdmin && (
          <TabsContent value="profit">
            <ProfitReport />
          </TabsContent>
        )}
        {isAdmin && (
          <TabsContent value="returns">
            <SalesReturns />
          </TabsContent>
        )}
        {isAdmin && (
          <TabsContent value="summary">
            <StockSummary />
          </TabsContent>
        )}
        {isAdmin && (
          <TabsContent value="vendors">
            <VendorSection vendorSubTab={vendorSubTab} setVendorSubTab={setVendorSubTab} />
          </TabsContent>
        )}
        <TabsContent value="transfers">
          <TransferHistory />
        </TabsContent>
        {isAdmin && (
          <TabsContent value="warehouse">
            <WarehouseView />
          </TabsContent>
        )}
        <TabsContent value="about">
          <AboutPage />
        </TabsContent>
      </Tabs>
      )}

      {isAdmin && <UserManager open={userManagerOpen} onOpenChange={setUserManagerOpen} />}
      {isAdmin && <StoreManager open={storeManagerOpen} onOpenChange={setStoreManagerOpen} />}

      {/* Global Footer */}
      <div
        style={{
          position: "fixed",
          bottom: 0,
          left: 0,
          right: 0,
          minHeight: "28px",
          background: "#1A1A2E",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 50,
          borderTop: "1px solid #2A2A4E",
          padding: "4px 8px",
          textAlign: "center",
        }}
      >
        <span style={{ fontSize: "10px", color: "#8888AA", letterSpacing: "0.3px", lineHeight: 1.4 }}>
          © 2026 BM Electronic. All Rights Reserved.
          <span className="hidden sm:inline">&nbsp;&nbsp;|&nbsp;&nbsp;BM Store v1.0.0&nbsp;&nbsp;|&nbsp;&nbsp;Birendranagar, Surkhet, Nepal&nbsp;&nbsp;|&nbsp;&nbsp;</span>
          <span className="sm:hidden">&nbsp;&nbsp;|&nbsp;&nbsp;</span>
          Unauthorized use of this software is prohibited.
        </span>
      </div>
    </main>
  );
}

function VendorSection({
  vendorSubTab,
  setVendorSubTab,
}: {
  vendorSubTab: string;
  setVendorSubTab: (v: string) => void;
}) {
  return (
    <div>
      <div className="flex flex-nowrap gap-1 overflow-x-auto overflow-y-hidden border-b border-border/60 pb-2 mb-4">
        <Button variant={vendorSubTab === "dashboard" ? "default" : "ghost"} size="sm" onClick={() => setVendorSubTab("dashboard")} className="h-8 text-xs sm:text-sm">
          <LayoutDashboard className="mr-1 size-3.5" /> Dashboard
        </Button>
        <Button variant={vendorSubTab === "master" ? "default" : "ghost"} size="sm" onClick={() => setVendorSubTab("master")} className="h-8 text-xs sm:text-sm">
          <Users className="mr-1 size-3.5" /> Master
        </Button>
        <Button variant={vendorSubTab === "ledger" ? "default" : "ghost"} size="sm" onClick={() => setVendorSubTab("ledger")} className="h-8 text-xs sm:text-sm">
          <BookOpen className="mr-1 size-3.5" /> Ledger
        </Button>
        <Button variant={vendorSubTab === "payments" ? "default" : "ghost"} size="sm" onClick={() => setVendorSubTab("payments")} className="h-8 text-xs sm:text-sm">
          <CreditCard className="mr-1 size-3.5" /> Payments
        </Button>
        <Button variant={vendorSubTab === "returns" ? "default" : "ghost"} size="sm" onClick={() => setVendorSubTab("returns")} className="h-8 text-xs sm:text-sm">
          <RotateCcw className="mr-1 size-3.5" /> Returns
        </Button>
        <Button variant={vendorSubTab === "reports" ? "default" : "ghost"} size="sm" onClick={() => setVendorSubTab("reports")} className="h-8 text-xs sm:text-sm">
          <FileText className="mr-1 size-3.5" /> Reports
        </Button>
      </div>
      {vendorSubTab === "dashboard" && <VendorDashboard />}
      {vendorSubTab === "master" && <VendorMaster />}
      {vendorSubTab === "ledger" && <VendorLedger />}
      {vendorSubTab === "payments" && <VendorPayments />}
      {vendorSubTab === "returns" && <PurchaseReturns />}
      {vendorSubTab === "reports" && <VendorReports />}
    </div>
  );
}

function Index() {
  return (
    <StoreProvider>
      <IndexInner />
    </StoreProvider>
  );
}
