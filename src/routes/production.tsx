import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Activity,
  Boxes,
  CheckCircle2,
  Download,
  Edit2,
  Layers,
  Plus,
  ShieldAlert,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

import { useProductionData } from "@/context/production-data-context";
import {
  DataTable,
  FilterBar,
  ImportDialog,
  MetricCard,
  PageHeading,
  downloadCsv,
  formatNumber,
} from "@/components/dashboard/app-shell";
import { ProductionRecordDialog } from "@/components/dashboard/production-record-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { downloadClientWorkbook, plungerLifeByRecordId, productionRecordExportRows, rejectionCount, shiftGroupKey, shiftShotBalances, type ProductionRecord } from "@/lib/production-data";

export const Route = createFileRoute("/production")({
  component: ProductionPage,
});

function ProductionPage() {
  const { filteredRecords, records, kpis, deleteRecord, permissions } = useProductionData();
  const shiftBalances = useMemo(() => {
    const map = new Map<string, number | null>();
    shiftShotBalances(records).forEach((row) => {
      map.set(shiftGroupKey(row), row.shortageExcess);
    });
    return map;
  }, [records]);
  const plungerLife = useMemo(() => plungerLifeByRecordId(records), [records]);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<ProductionRecord | null>(null);
  const [deletingRecord, setDeletingRecord] = useState<ProductionRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteConfirm = async () => {
    if (!deletingRecord) return;
    setIsDeleting(true);
    try {
      await deleteRecord(deletingRecord.id);
      toast.success(`Record for ${deletingRecord.machine} (${deletingRecord.time}) deleted.`);
      setDeletingRecord(null);
    } catch {
      toast.error("Failed to delete record.");
    } finally {
      setIsDeleting(false);
    }
  };

  const columns = useMemo(() => [
    {
      key: "time" as keyof ProductionRecord,
      label: "Time Slot",
      render: (r: ProductionRecord) => (
        <span className="font-semibold text-foreground font-mono text-xs">{r.time}</span>
      ),
      sortValue: (r: ProductionRecord) => r.time,
    },
    {
      key: "machine" as keyof ProductionRecord,
      label: "Machine",
      render: (r: ProductionRecord) => (
        <Badge variant="outline" className="font-medium text-xs">
          {r.machine}
        </Badge>
      ),
      sortValue: (r: ProductionRecord) => r.machine,
    },
    {
      key: "operator" as keyof ProductionRecord,
      label: "Operator",
      render: (r: ProductionRecord) => <span className="text-xs">{r.operator}</span>,
      sortValue: (r: ProductionRecord) => r.operator,
    },
    {
      key: "shift" as keyof ProductionRecord,
      label: "Shift",
      render: (r: ProductionRecord) => (
        <Badge variant={r.shift.includes("A") ? "secondary" : "default"} className="text-[11px]">
          {r.shift}
        </Badge>
      ),
      sortValue: (r: ProductionRecord) => r.shift,
    },
    {
      key: "part" as keyof ProductionRecord,
      label: "Part / Item Code",
      render: (r: ProductionRecord) => (
        <span className="truncate text-xs font-mono max-w-[180px] block">{r.part}</span>
      ),
      sortValue: (r: ProductionRecord) => r.part,
    },
    {
      key: "target" as keyof ProductionRecord,
      label: "Target (shots)",
      render: (r: ProductionRecord) => (
        <span className="tabular-nums font-medium text-muted-foreground text-xs">{formatNumber(r.target)}</span>
      ),
      sortValue: (r: ProductionRecord) => r.target,
    },
    {
      key: "actual" as keyof ProductionRecord,
      label: "Production (shots)",
      render: (r: ProductionRecord) => (
        <span className="tabular-nums font-bold text-foreground text-xs">{formatNumber(r.actual)}</span>
      ),
      sortValue: (r: ProductionRecord) => r.actual,
    },
    {
      key: "goodShots" as keyof ProductionRecord,
      label: "Actual/OK shots",
      render: (r: ProductionRecord) => (
        <span className="tabular-nums font-semibold text-emerald-600 dark:text-emerald-400 text-xs">
          {formatNumber(r.goodShots)}
        </span>
      ),
      sortValue: (r: ProductionRecord) => r.goodShots,
    },
    {
      key: "operatorRejections" as keyof ProductionRecord,
      label: "Recorded rejections",
      render: (r: ProductionRecord) => (
        <span className="tabular-nums text-destructive font-semibold text-xs">
          {rejectionCount(r)}
        </span>
      ),
      sortValue: (r: ProductionRecord) => rejectionCount(r),
    },
    {
      key: "machineCounterShots" as keyof ProductionRecord,
      label: "Shift ±",
      render: (r: ProductionRecord) => {
        const value = shiftBalances.get(shiftGroupKey(r));
        return (
          <span className="tabular-nums text-xs" title="Shift shortage/excess. Positive is excess, negative is shortage.">
            {value == null ? "—" : formatNumber(value)}
          </span>
        );
      },
      sortValue: (r: ProductionRecord) => shiftBalances.get(shiftGroupKey(r)) ?? 0,
    },
    {
      key: "id" as keyof ProductionRecord,
      label: "Achievement",
      render: (r: ProductionRecord) => {
        const ach = r.target > 0 ? (r.actual / r.target) * 100 : 0;
        return (
          <span className="tabular-nums font-bold text-xs">
            {ach.toFixed(1)}%
          </span>
        );
      },
      sortValue: (r: ProductionRecord) => (r.target > 0 ? r.actual / r.target : 0),
    },
    {
      key: "source" as keyof ProductionRecord,
      label: "Source",
      render: (r: ProductionRecord) => (
        <span className="text-[10px] text-muted-foreground uppercase font-mono tracking-wider">
          {r.source || "demo"}
        </span>
      ),
      sortValue: (r: ProductionRecord) => r.source || "demo",
    },
    {
      key: "date" as keyof ProductionRecord,
      label: "Actions",
      render: (r: ProductionRecord) => (
        <div className="flex items-center gap-1">
          {permissions.editRecords && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7 text-muted-foreground hover:text-foreground"
              title="Edit record"
              onClick={() => setEditingRecord(r)}
            >
              <Edit2 className="size-3.5" />
            </Button>
          )}
          {permissions.deleteRecords && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7 text-muted-foreground hover:text-destructive"
              title="Delete record"
              onClick={() => setDeletingRecord(r)}
            >
              <Trash2 className="size-3.5" />
            </Button>
          )}
        </div>
      ),
    },
  ].filter((column) => column.label !== "Actions" || permissions.editRecords || permissions.deleteRecords), [permissions.editRecords, permissions.deleteRecords, shiftBalances]);

  const handleExportAll = () => {
    downloadCsv(productionRecordExportRows(filteredRecords), `hpdc-production-log-${Date.now()}.csv`);
  };

  const handleExportWorkbook = async () => {
    await downloadClientWorkbook(records, `hpdc-october-layout-${Date.now()}.xlsx`, filteredRecords);
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Hourly Production Records"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {permissions.addRecords && (
              <Button
                onClick={() => setAddModalOpen(true)}
                size="sm"
                className="gap-1.5 text-xs font-semibold"
              >
                <Plus className="size-4" /> Add Record
              </Button>
            )}
            {permissions.importRecords && (
              <Button
                onClick={() => setImportModalOpen(true)}
                size="sm"
                variant="outline"
                className="gap-1.5 text-xs font-medium"
              >
                <Upload className="size-3.5" /> Import Excel
              </Button>
            )}
            {permissions.exportRecords && (
              <Button
                onClick={handleExportAll}
                size="sm"
                variant="ghost"
                className="gap-1.5 text-xs border border-border"
              >
                <Download className="size-3.5" /> Export CSV
              </Button>
            )}
            {permissions.exportRecords && (
              <Button
                onClick={handleExportWorkbook}
                size="sm"
                variant="ghost"
                className="gap-1.5 text-xs border border-border"
              >
                <Download className="size-3.5" /> Export Excel
              </Button>
            )}
          </div>
        }
      />

      <FilterBar />

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <MetricCard
          label="Filtered Production (shots)"
          value={formatNumber(kpis.totalProduction)}
          detail={`Target: ${formatNumber(kpis.productionTarget)}`}
          icon={Boxes}
          accent="primary"
        />
        <MetricCard
          label="Actual/OK shots"
          value={formatNumber(kpis.goodShots)}
          detail={kpis.totalProduction > 0 ? `Shot yield ${kpis.qualityPct}%.` : "No production shots"}
          icon={CheckCircle2}
          accent="primary"
        />
        <MetricCard
          label="Total Rejections"
          value={formatNumber(kpis.totalRejections)}
          detail={`${kpis.rejectionRate}% of production shots`}
          icon={ShieldAlert}
          accent={kpis.totalRejections > 100 ? "danger" : "warning"}
        />
        <MetricCard
          label="Overall Achievement"
          value={`${kpis.achievementPct}%`}
          detail=""
          icon={Activity}
          accent="info"
        />
      </div>

      {/* Production Records Table with CRUD */}
      <DataTable
        title="Production Telemetry Log"
        rows={filteredRecords}
        columns={columns}
        searchPlaceholder="Search machine, operator, part code, shift, time..."
        filename="hpdc-hourly-production.csv"
        allowExport={permissions.exportRecords}
        searchValue={(r) => `${r.machine} ${r.operator} ${r.shiftSupervisor ?? ""} ${r.part} ${r.itemCode ?? ""} ${r.shift} ${r.date} ${r.time} ${r.source}`}
      />

      {/* Add / Edit Record Dialog */}
      <ProductionRecordDialog
        open={addModalOpen || !!editingRecord}
        onOpenChange={(open) => {
          if (!open) {
            setAddModalOpen(false);
            setEditingRecord(null);
          }
        }}
        recordToEdit={editingRecord}
      />

      {/* Excel Import Dialog */}
      <ImportDialog open={importModalOpen} onOpenChange={setImportModalOpen} />

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deletingRecord} onOpenChange={(open) => !open && setDeletingRecord(null)}>
        <DialogContent className="max-w-md rounded-lg p-5">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive text-base">
              <Trash2 className="size-4" /> Delete Production Record?
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground pt-1.5 leading-relaxed">
              Are you sure you want to delete the record for{" "}
              <strong>{deletingRecord?.machine}</strong> at{" "}
              <strong>{deletingRecord?.time}</strong> on{" "}
              <strong>{deletingRecord?.date}</strong>? All dashboard KPIs and charts will update immediately.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDeletingRecord(null)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={handleDeleteConfirm}
              disabled={isDeleting}
            >
              {isDeleting ? "Deleting…" : "Confirm Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
