import { useState } from "react";
import { BookOpen, FileBarChart2, FileSpreadsheet, PackageCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GrnAccountingView } from "@/components/GrnAccountingView";
import { GrnManager } from "@/components/GrnManager";
import { GrnReportsView } from "@/components/GrnReportsView";
import { PurchaseBillManager } from "@/components/PurchaseBillManager";

type SubTab = "grn" | "bills" | "accounting" | "reports";

export function GrnBillingHub() {
  const [subTab, setSubTab] = useState<SubTab>("grn");
  const [refreshKey, setRefreshKey] = useState<number>(0);

  const bumpRefresh = () => setRefreshKey((k) => k + 1);

  return (
    <div>
      <div className="mb-4 flex flex-nowrap gap-1 overflow-x-auto overflow-y-hidden border-b border-border/60 pb-2">
        <Button
          variant={subTab === "grn" ? "default" : "ghost"}
          size="sm"
          onClick={() => setSubTab("grn")}
          className="h-8 text-xs sm:text-sm"
        >
          <PackageCheck className="mr-1.5 size-3.5" /> GRN &amp; Stock
        </Button>
        <Button
          variant={subTab === "bills" ? "default" : "ghost"}
          size="sm"
          onClick={() => setSubTab("bills")}
          className="h-8 text-xs sm:text-sm"
        >
          <FileSpreadsheet className="mr-1.5 size-3.5" /> VAT Purchase Bills
        </Button>
        <Button
          variant={subTab === "accounting" ? "default" : "ghost"}
          size="sm"
          onClick={() => setSubTab("accounting")}
          className="h-8 text-xs sm:text-sm"
        >
          <BookOpen className="mr-1.5 size-3.5" /> Accounting &amp; Journals
        </Button>
        <Button
          variant={subTab === "reports" ? "default" : "ghost"}
          size="sm"
          onClick={() => setSubTab("reports")}
          className="h-8 text-xs sm:text-sm"
        >
          <FileBarChart2 className="mr-1.5 size-3.5" /> Reports
        </Button>
      </div>

      {subTab === "grn" && <GrnManager onChanged={bumpRefresh} />}
      {subTab === "bills" && <PurchaseBillManager onChanged={bumpRefresh} />}
      {subTab === "accounting" && <GrnAccountingView refreshKey={refreshKey} />}
      {subTab === "reports" && <GrnReportsView refreshKey={refreshKey} />}
    </div>
  );
}
