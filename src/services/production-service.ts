import {
  assertStorableRecord,
  demoProductionRecords,
  getRecordIdentity,
  hydrateRecordMetadata,
  machineIdFromName,
  type ProductionRecord,
} from "@/lib/production-data";

const STORAGE_KEY = "hpdc_production_records_v2";

export type ImportResultSummary = {
  totalProcessed: number;
  addedCount: number;
  duplicateCount: number;
  invalidCount: number;
  errors: string[];
};

/**
 * Dedicated production data persistence and business logic service.
 * Designed with an API-ready interface so it can be swapped with backend endpoints.
 */
class ProductionService {
  /** One synchronous startup read, with the existing demo fallback and default persistence. */
  public initializeRecords(): ProductionRecord[] {
    let raw = demoProductionRecords;
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored) as ProductionRecord[];
          if (Array.isArray(parsed) && parsed.length > 0) raw = parsed;
        } else {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(raw));
        }
      } catch (e) {
        console.error("Failed to initialize production records in localStorage:", e);
      }
    }
    return raw.map((row) => hydrateRecordMetadata(row));
  }

  /**
   * Load all production records from persistence (or demo data default).
   */
  /** Stored rows only. Display aliases are added later and are not written back. */
  private readRawRecords(): ProductionRecord[] {
    if (typeof window === "undefined") return demoProductionRecords;
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as ProductionRecord[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      console.error("Failed to read records from localStorage:", e);
    }
    return demoProductionRecords;
  }

  public async getRecords(): Promise<ProductionRecord[]> {
    const raw = this.readRawRecords();
    if (typeof window !== "undefined" && !localStorage.getItem(STORAGE_KEY)) {
      await this.saveRecords(raw);
    }
    return raw.map((row) => hydrateRecordMetadata(row));
  }

  /**
   * Persist all records to storage.
   */
  public async saveRecords(records: ProductionRecord[]): Promise<void> {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch (e) {
      console.error("Failed to persist records to localStorage:", e);
      throw new Error("Unable to save records to browser storage. Quota may be exceeded.");
    }
  }

  /**
   * Add a single new manual production record.
   */
  public async addRecord(
    recordData: Omit<ProductionRecord, "id" | "source">
  ): Promise<ProductionRecord> {
    assertStorableRecord(recordData);
    const existing = this.readRawRecords();

    // Check for duplicate record
    const targetIdentity = getRecordIdentity(recordData);
    const isDuplicate = existing.some(
      (r) => getRecordIdentity(r) === targetIdentity
    );

    if (isDuplicate) {
      throw new Error(
        `A record for ${recordData.machine} on ${recordData.date} (${recordData.shift}, ${recordData.time}) already exists.`
      );
    }

    const newRecord: ProductionRecord = {
      ...recordData,
      id: `man-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      machineId: recordData.machineId || machineIdFromName(recordData.machine),
      source: "manual",
    };

    const updated = [newRecord, ...existing];
    await this.saveRecords(updated);
    return hydrateRecordMetadata(newRecord);
  }

  /**
   * Update an existing production record.
   */
  public async updateRecord(
    id: string,
    updates: Partial<Omit<ProductionRecord, "id" | "source">>
  ): Promise<ProductionRecord> {
    const existing = [...this.readRawRecords()];
    const index = existing.findIndex((r) => r.id === id);

    if (index === -1) {
      throw new Error(`Record with id ${id} not found.`);
    }

    const current = existing[index];
    if (!current) throw new Error(`Record with id ${id} not found.`);
    const updatedRecord: ProductionRecord = {
      ...current,
      ...updates,
      machineId: updates.machine ? machineIdFromName(updates.machine) : current.machineId,
    };
    if (Object.prototype.hasOwnProperty.call(updates, "totalSacrifice")) {
      const sacrificeFields = ["startupOnShot", "blowHoleCheck", "proofMachining", "concentricityCheck"] as const;
      sacrificeFields.forEach((field) => {
        if (!Object.prototype.hasOwnProperty.call(updates, field)) delete updatedRecord[field];
      });
    }
    assertStorableRecord(updatedRecord);

    // If identity changed, ensure no collision with another record
    const updatedIdentity = getRecordIdentity(updatedRecord);
    const collision = existing.some(
      (r) => r.id !== id && getRecordIdentity(r) === updatedIdentity
    );
    if (collision) {
      throw new Error(
        `Another record already exists for ${updatedRecord.machine} on ${updatedRecord.date} (${updatedRecord.shift}, ${updatedRecord.time}).`
      );
    }

    existing[index] = updatedRecord;
    await this.saveRecords(existing);
    return hydrateRecordMetadata(updatedRecord);
  }

  /**
   * Delete a production record by id.
   */
  public async deleteRecord(id: string): Promise<boolean> {
    const existing = this.readRawRecords();
    const filtered = existing.filter((r) => r.id !== id);

    if (filtered.length === existing.length) {
      return false;
    }

    await this.saveRecords(filtered);
    return true;
  }

  /**
   * Import multiple production records with duplicate detection and validation.
   */
  public async importRecords(
    incoming: Omit<ProductionRecord, "id" | "source">[]
  ): Promise<ImportResultSummary> {
    const existing = this.readRawRecords();
    const existingIdentities = new Set(existing.map((r) => getRecordIdentity(r)));

    const validNewRecords: ProductionRecord[] = [];
    let duplicateCount = 0;
    let invalidCount = 0;
    const errors: string[] = [];

    const batchId = Date.now();

    incoming.forEach((item, index) => {
      try {
        if (!item.date?.trim() || !item.shift?.trim() || !item.machine?.trim()) {
          throw new Error("Date, shift, and machine are required.");
        }
        assertStorableRecord(item);
      } catch (error) {
        invalidCount++;
        errors.push(`Row ${index + 1}: ${error instanceof Error ? error.message : "Invalid production values."}`);
        return;
      }

      const identity = getRecordIdentity(item);
      if (existingIdentities.has(identity)) {
        duplicateCount++;
        return;
      }

      existingIdentities.add(identity);
      validNewRecords.push({
        ...item,
        id: `imp-${batchId}-${index}`,
        machineId: item.machineId || machineIdFromName(item.machine),
        source: "imported",
      });
    });

    if (validNewRecords.length > 0) {
      const merged = [...validNewRecords, ...existing];
      await this.saveRecords(merged);
    }

    return {
      totalProcessed: incoming.length,
      addedCount: validNewRecords.length,
      duplicateCount,
      invalidCount,
      errors: errors.slice(0, 5), // Keep top 5 errors for clean reporting
    };
  }

  /**
   * Reset data to default demo records.
   */
  public async resetToDemo(): Promise<ProductionRecord[]> {
    await this.saveRecords(demoProductionRecords);
    return demoProductionRecords.map((row) => hydrateRecordMetadata(row));
  }
}

export const productionService = new ProductionService();
