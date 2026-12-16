import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";

import {
  calculateKPIs,
  defaultFilters,
  demoDowntimeEvents,
  demoMachines,
  demoParts,
  filterDowntimeEvents,
  filterProductionRecords,
  type CalculatedKPIs,
  type DashboardFilters,
  type DowntimeEvent,
  type MachineSummary,
  type ProductionRecord,
} from "@/lib/production-data";
import {
  authenticateDemo,
  lockedPermissions,
  permissionsForRole,
  readDemoSession,
  writeDemoSession,
  type DemoPermissions,
  type DemoSession,
} from "@/lib/demo-access";
import {
  productionService,
  type ImportResultSummary,
} from "@/services/production-service";

type ProductionDataContextValue = {
  records: ProductionRecord[];
  downtimeEvents: DowntimeEvent[];
  machines: MachineSummary[];
  allParts: string[];
  allOperators: string[];
  filters: DashboardFilters;
  setFilters: React.Dispatch<React.SetStateAction<DashboardFilters>>;
  updateFilter: <K extends keyof DashboardFilters>(key: K, value: DashboardFilters[K]) => void;
  resetFilters: () => void;
  filteredRecords: ProductionRecord[];
  filteredDowntime: DowntimeEvent[];
  kpis: CalculatedKPIs;
  addRecord: (record: Omit<ProductionRecord, "id" | "source">) => Promise<ProductionRecord>;
  updateRecord: (id: string, updates: Partial<Omit<ProductionRecord, "id" | "source">>) => Promise<ProductionRecord>;
  deleteRecord: (id: string) => Promise<boolean>;
  importRecords: (records: Omit<ProductionRecord, "id" | "source">[]) => Promise<ImportResultSummary>;
  resetToDemoData: () => Promise<void>;
  importedCount: number;
  manualCount: number;
  session: DemoSession | null;
  sessionReady: boolean;
  login: (username: string, password: string) => string | null;
  logout: () => void;
  permissions: DemoPermissions;
};

const ProductionDataContext = createContext<ProductionDataContextValue | undefined>(undefined);

export function ProductionDataProvider({ children }: PropsWithChildren) {
  const [records, setRecords] = useState<ProductionRecord[]>(() => productionService.initializeRecords());

  const [downtimeEvents] = useState<DowntimeEvent[]>(() => demoDowntimeEvents);
  const [machines] = useState<MachineSummary[]>(() => demoMachines);
  const [filters, setFilters] = useState<DashboardFilters>(defaultFilters);
  const [session, setSession] = useState<DemoSession | null>(null);
  const [sessionReady, setSessionReady] = useState(false);

  useEffect(() => {
    setSession(readDemoSession());
    setSessionReady(true);
  }, []);

  const login = useCallback((username: string, password: string) => {
    const next = authenticateDemo(username, password);
    if (!next) return "Username or password is incorrect.";
    setSession(next);
    writeDemoSession(next);
    return null;
  }, []);

  const logout = useCallback(() => {
    setSession(null);
    writeDemoSession(null);
  }, []);

  const permissions = useMemo(
    () => (session ? permissionsForRole(session.role) : lockedPermissions),
    [session],
  );

  const addRecord = useCallback(async (recordData: Omit<ProductionRecord, "id" | "source">) => {
    if (!permissions.addRecords) throw new Error("This role cannot add records.");
    const created = await productionService.addRecord(recordData);
    setRecords((prev) => [created, ...prev]);
    return created;
  }, [permissions.addRecords]);

  const updateRecord = useCallback(
    async (id: string, updates: Partial<Omit<ProductionRecord, "id" | "source">>) => {
      if (!permissions.editRecords) throw new Error("This role cannot edit records.");
      const updated = await productionService.updateRecord(id, updates);
      setRecords((prev) => prev.map((r) => (r.id === id ? updated : r)));
      return updated;
    },
    [permissions.editRecords]
  );

  const deleteRecord = useCallback(async (id: string) => {
    if (!permissions.deleteRecords) throw new Error("This role cannot delete records.");
    const success = await productionService.deleteRecord(id);
    if (success) {
      setRecords((prev) => prev.filter((r) => r.id !== id));
    }
    return success;
  }, [permissions.deleteRecords]);

  const importRecords = useCallback(
    async (incoming: Omit<ProductionRecord, "id" | "source">[]) => {
      if (!permissions.importRecords) throw new Error("This role cannot import records.");
      const result = await productionService.importRecords(incoming);
      const reloaded = await productionService.getRecords();
      setRecords(reloaded);
      return result;
    },
    [permissions.importRecords]
  );

  const resetToDemoData = useCallback(async () => {
    if (!permissions.deleteRecords) throw new Error("This role cannot delete records.");
    const fresh = await productionService.resetToDemo();
    setRecords(fresh);
    setFilters(defaultFilters);
  }, [permissions.deleteRecords]);

  const updateFilter = useCallback(
    <K extends keyof DashboardFilters>(key: K, value: DashboardFilters[K]) => {
      setFilters((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const resetFilters = useCallback(() => {
    setFilters(defaultFilters);
  }, []);

  const filteredRecords = useMemo(
    () => filterProductionRecords(records, filters),
    [records, filters]
  );

  const filteredDowntime = useMemo(
    () => filterDowntimeEvents(downtimeEvents, filters),
    [downtimeEvents, filters]
  );

  const kpis = useMemo(
    () => calculateKPIs(filteredRecords, filteredDowntime, records),
    [filteredRecords, filteredDowntime, records]
  );

  const allParts = useMemo(() => {
    const set = new Set<string>(demoParts);
    records.forEach((r) => {
      if (r.part) set.add(r.part);
    });
    return Array.from(set);
  }, [records]);

  const allOperators = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      if (r.operator) set.add(r.operator);
    });
    return Array.from(set);
  }, [records]);

  const importedCount = records.filter((r) => r.source === "imported").length;
  const manualCount = records.filter((r) => r.source === "manual").length;

  return (
    <ProductionDataContext.Provider
      value={{
        records,
        downtimeEvents,
        machines,
        allParts,
        allOperators,
        filters,
        setFilters,
        updateFilter,
        resetFilters,
        filteredRecords,
        filteredDowntime,
        kpis,
        addRecord,
        updateRecord,
        deleteRecord,
        importRecords,
        resetToDemoData,
        importedCount,
        manualCount,
        session,
        sessionReady,
        login,
        logout,
        permissions,
      }}
    >
      {children}
    </ProductionDataContext.Provider>
  );
}

export function useProductionData(): ProductionDataContextValue {
  const context = useContext(ProductionDataContext);
  if (!context) throw new Error("useProductionData must be used inside ProductionDataProvider.");
  return context;
}
