import {
  ITEM_MASTER_CAST_HEAVIER_THAN_SHOT,
  ITEM_MASTER_DATA,
  ITEM_MASTER_DUPLICATES,
  ITEM_MASTER_MISSING,
  ITEM_MASTER_ZERO_WEIGHTS,
} from "@/lib/master-data";

export type ItemMasterRecord = {
  sourceRow: number;
  itemCode: string;
  partName: string;
  shotWeight: number | null;
  castingWeight: number | null;
  cavity: number | null;
  hourlyTarget: number | null;
  plungerSize: string;
  demoMetrics: boolean;
};

export const ITEM_MASTER: ItemMasterRecord[] = ITEM_MASTER_DATA;

/** Kept only so already saved demo parts still resolve. They are not offered in the item list. */
const STORED_DEMO_ITEMS: ItemMasterRecord[] = [
  { sourceRow: 0, itemCode: "HPDC-PH-101", partName: "Pump Housing", shotWeight: 480, castingWeight: 355, cavity: 2, hourlyTarget: 250, plungerSize: "", demoMetrics: true },
  { sourceRow: 0, itemCode: "HPDC-VB-204", partName: "Valve Body", shotWeight: 410, castingWeight: 295, cavity: 2, hourlyTarget: 260, plungerSize: "", demoMetrics: true },
  { sourceRow: 0, itemCode: "HPDC-BK-402", partName: "Bracket 4B", shotWeight: 220, castingWeight: 160, cavity: 4, hourlyTarget: 280, plungerSize: "", demoMetrics: true },
  { sourceRow: 0, itemCode: "HPDC-TC-801", partName: "Transmission Case", shotWeight: 1680, castingWeight: 1240, cavity: 1, hourlyTarget: 420, plungerSize: "", demoMetrics: true },
  { sourceRow: 0, itemCode: "HPDC-CB-505", partName: "Cylinder Block", shotWeight: 1920, castingWeight: 1450, cavity: 1, hourlyTarget: 420, plungerSize: "", demoMetrics: true },
  { sourceRow: 0, itemCode: "HPDC-GH-303", partName: "Gear Housing", shotWeight: 2350, castingWeight: 1780, cavity: 1, hourlyTarget: 520, plungerSize: "", demoMetrics: true },
];

export const ITEM_MASTER_ISSUES = {
  duplicates: ITEM_MASTER_DUPLICATES,
  missingValues: ITEM_MASTER_MISSING,
  castHeavierThanShot: ITEM_MASTER_CAST_HEAVIER_THAN_SHOT,
  zeroWeights: ITEM_MASTER_ZERO_WEIGHTS,
  weightUnit:
    "The October 120T sheet labels the shot-weight total as kilograms (TOTAL MELTING IN KGS). DATA.xlsx does not name a unit for SHOT WEIGH or CAST WEIGHT. Values stay as entered and are not divided by 1,000.",
} as const;

export function partLabel(item: Pick<ItemMasterRecord, "itemCode" | "partName">): string {
  return item.itemCode ? `${item.itemCode} (${item.partName})` : item.partName;
}

export function searchItems(raw: string): ItemMasterRecord[] {
  const query = raw.trim().toLowerCase();
  if (!query) return ITEM_MASTER;

  const matches = ITEM_MASTER.filter((item) =>
    item.itemCode.toLowerCase().includes(query) || item.partName.toLowerCase().includes(query),
  );
  const rank = (item: ItemMasterRecord) => {
    const code = item.itemCode.toLowerCase();
    const name = item.partName.toLowerCase();
    if (code === query) return 0;
    if (name === query) return 1;
    if (code.startsWith(query)) return 2;
    if (name.startsWith(query)) return 3;
    if (code.includes(query)) return 4;
    return 5;
  };
  return matches.sort((a, b) => rank(a) - rank(b));
}

export function matchItem(raw: string | null | undefined): ItemMasterRecord | undefined {
  const value = raw?.trim();
  if (!value) return undefined;
  const folded = value.toLowerCase();
  const lists = [ITEM_MASTER, STORED_DEMO_ITEMS];
  for (const list of lists) {
    const exact = list.find((item) => item.itemCode.toLowerCase() === folded);
    if (exact) return exact;
  }
  for (const list of lists) {
    const match = list.find(
      (item) =>
        partLabel(item).toLowerCase() === folded ||
        item.partName.toLowerCase() === folded ||
        (item.itemCode !== "" && folded.startsWith(`${item.itemCode.toLowerCase()} `)),
    );
    if (match) return match;
  }
  return undefined;
}
