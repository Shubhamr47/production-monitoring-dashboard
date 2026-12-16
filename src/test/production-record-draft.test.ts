import { beforeEach, describe, expect, it } from "vitest";

import {
  clearProductionAddDraft,
  productionAddDraftStorageKey,
  readProductionAddDraft,
  writeProductionAddDraft,
  type ProductionAddDraft,
} from "@/lib/production-record-draft";

const sampleDraft: ProductionAddDraft = {
  date: "2026-12-15",
  machine: "120T",
  shift: "Shift A",
  time: "06:00",
  supervisor: "Supervisor",
  operator: "Operator",
  itemCode: "ITEM-1",
  selectedSourceRow: 12,
  target: "100",
  targetOverridden: false,
  hours: "1",
  offShots: "2",
  productionShots: "98",
  actualShots: "95",
  machineCounter: "1000",
  reasonRows: [{ reasonCode: "R1", quantity: "3" }],
  rejectionComment: "Review this lot",
  sacrificeRows: [{ field: "startupOnShot", quantity: "1" }],
  reworkQuantity: "0",
  reworkReason: "",
  ncQuantity: "0",
  idleCode: "I1",
  ingotAlloy: "ADC12",
  heatNumber: "H1",
  dieCoat: "0.1",
  shotBeads: "0.2",
  plungerSize: "60",
  plungerStatus: "Not changed",
  plungerOpening: "10",
  consumablesOpen: true,
  oeeNumbers: {
    availableMinutes: "60",
    idleMinutes: "5",
    pdcRejections: "1",
    fiRejections: "0",
    reworkNc: "0",
    qcRejections: "0",
    mcRejections: "0",
    shortage: "0",
  },
};

describe("production add record drafts", () => {
  beforeEach(() => localStorage.clear());

  it("persists and clears a draft under a user-specific LocalStorage key", () => {
    const supervisorKey = productionAddDraftStorageKey("supervisor");
    const managerKey = productionAddDraftStorageKey("manager");

    expect(supervisorKey).not.toBe(managerKey);
    writeProductionAddDraft(supervisorKey, sampleDraft);

    expect(readProductionAddDraft(supervisorKey)).toEqual(sampleDraft);
    expect(readProductionAddDraft(managerKey)).toBeNull();

    clearProductionAddDraft(supervisorKey);
    expect(readProductionAddDraft(supervisorKey)).toBeNull();
  });

  it("uses a separate anonymous key when user identity is unavailable", () => {
    expect(productionAddDraftStorageKey()).not.toBe(productionAddDraftStorageKey("supervisor"));
  });
});
