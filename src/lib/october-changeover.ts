/* Extracted from the October client workbooks. Blank cells are omitted. Excel error text is kept. */
export type DieChangeoverRow = {
  serial: string | null;
  date: string;
  supervisor: string;
  shift: string;
  itemCode: string;
  itemName: string;
  dieLoadingMinutes: number | null;
  preheatingMinutes: number | null;
  autoSprayerSetupMinutes: number | null;
  startupMinutes: number | null;
  timeTakenMinutes: number | null;
};

export const DIE_CHANGEOVER_120T: DieChangeoverRow[] = [
  {
    "serial": "1",
    "date": "01-10-20206",
    "supervisor": "MANJU",
    "shift": "A",
    "itemCode": "1291",
    "itemName": "#REF!",
    "dieLoadingMinutes": 25,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 15,
    "timeTakenMinutes": 40
  },
  {
    "serial": "2",
    "date": "10/4/26",
    "supervisor": "RAVI",
    "shift": "A",
    "itemCode": "142",
    "itemName": "#REF!",
    "dieLoadingMinutes": 0,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 21,
    "timeTakenMinutes": 21
  },
  {
    "serial": "3",
    "date": "10/5/26",
    "supervisor": "MANJU",
    "shift": "A",
    "itemCode": "",
    "itemName": "JIONT MAKITHA",
    "dieLoadingMinutes": 35,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 25,
    "timeTakenMinutes": 60
  },
  {
    "serial": "4",
    "date": "10/5/26",
    "supervisor": "RAVI",
    "shift": "B",
    "itemCode": "1303",
    "itemName": "#REF!",
    "dieLoadingMinutes": 30,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 20,
    "timeTakenMinutes": 50
  },
  {
    "serial": "5",
    "date": "10/6/26",
    "supervisor": "RAVI",
    "shift": "B",
    "itemCode": "225",
    "itemName": "#REF!",
    "dieLoadingMinutes": 20,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 14,
    "timeTakenMinutes": 34
  },
  {
    "serial": "6",
    "date": "10/7/26",
    "supervisor": "RAVI",
    "shift": "B",
    "itemCode": "2288",
    "itemName": "#REF!",
    "dieLoadingMinutes": 30,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 15,
    "timeTakenMinutes": 45
  },
  {
    "serial": "7",
    "date": "10/8/26",
    "supervisor": "MANJU",
    "shift": "A",
    "itemCode": "228",
    "itemName": "#REF!",
    "dieLoadingMinutes": 30,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 25,
    "timeTakenMinutes": 55
  },
  {
    "serial": "8",
    "date": "10/9/26",
    "supervisor": "MANJU",
    "shift": "A",
    "itemCode": "2300",
    "itemName": "BEARING BOX",
    "dieLoadingMinutes": 30,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 15,
    "timeTakenMinutes": 45
  },
  {
    "serial": "9",
    "date": "10/9/26",
    "supervisor": "RAVI",
    "shift": "B",
    "itemCode": "1251",
    "itemName": "#REF!",
    "dieLoadingMinutes": 25,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 10,
    "timeTakenMinutes": 35
  },
  {
    "serial": "10",
    "date": "10/10/26",
    "supervisor": "MANJU",
    "shift": "A",
    "itemCode": "2283",
    "itemName": "#REF!",
    "dieLoadingMinutes": 20,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 15,
    "timeTakenMinutes": 35
  },
  {
    "serial": "11",
    "date": "10/10/26",
    "supervisor": "RAVI",
    "shift": "B",
    "itemCode": "2294",
    "itemName": "#REF!",
    "dieLoadingMinutes": 30,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 25,
    "timeTakenMinutes": 55
  },
  {
    "serial": "12",
    "date": "10/10/26",
    "supervisor": "RAVI",
    "shift": "B",
    "itemCode": "2291",
    "itemName": "#REF!",
    "dieLoadingMinutes": 35,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 15,
    "timeTakenMinutes": 50
  },
  {
    "serial": "13",
    "date": "10/10/26",
    "supervisor": "RAVI",
    "shift": "B",
    "itemCode": "2297",
    "itemName": "CAP CAN 9416 VERIAN .2",
    "dieLoadingMinutes": 30,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 15,
    "timeTakenMinutes": 45
  },
  {
    "serial": "14",
    "date": "10/11/26",
    "supervisor": "SARAVANA",
    "shift": "A",
    "itemCode": "2293",
    "itemName": "#REF!",
    "dieLoadingMinutes": 0,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 30,
    "timeTakenMinutes": 30
  },
  {
    "serial": "15",
    "date": "10/12/26",
    "supervisor": "MANJU",
    "shift": "A",
    "itemCode": "1302",
    "itemName": "#REF!",
    "dieLoadingMinutes": 0,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 15,
    "timeTakenMinutes": 15
  },
  {
    "serial": "16",
    "date": "10/12/26",
    "supervisor": "RAJESH",
    "shift": "A",
    "itemCode": "141",
    "itemName": "#REF!",
    "dieLoadingMinutes": 30,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 25,
    "timeTakenMinutes": 55
  },
  {
    "serial": "17",
    "date": "10/12/26",
    "supervisor": "RAVI",
    "shift": "C",
    "itemCode": "2248",
    "itemName": "#REF!",
    "dieLoadingMinutes": 30,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 15,
    "timeTakenMinutes": 45
  },
  {
    "serial": "18",
    "date": "10/13/26",
    "supervisor": "SARAVANA",
    "shift": "A",
    "itemCode": "TRAIL",
    "itemName": "MOUNTING BRACKET",
    "dieLoadingMinutes": 35,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 20,
    "timeTakenMinutes": 55
  },
  {
    "serial": "19",
    "date": "10/13/26",
    "supervisor": "SARAVANA",
    "shift": "A",
    "itemCode": "1199",
    "itemName": "#REF!",
    "dieLoadingMinutes": 30,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 20,
    "timeTakenMinutes": 50
  },
  {
    "serial": "20",
    "date": "10/15/26",
    "supervisor": "SARAVANA",
    "shift": "A",
    "itemCode": "2278",
    "itemName": "#REF!",
    "dieLoadingMinutes": 30,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 15,
    "timeTakenMinutes": 45
  },
  {
    "serial": "21",
    "date": "10/16/26",
    "supervisor": "SARAVANA",
    "shift": "A",
    "itemCode": "1302",
    "itemName": "#REF!",
    "dieLoadingMinutes": 25,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 10,
    "timeTakenMinutes": 35
  },
  {
    "serial": "22",
    "date": "10/16/26",
    "supervisor": "SARAVANA",
    "shift": "A",
    "itemCode": "2278",
    "itemName": "#REF!",
    "dieLoadingMinutes": 25,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 10,
    "timeTakenMinutes": 35
  },
  {
    "serial": "23",
    "date": "10/22/26",
    "supervisor": "RAVI",
    "shift": "B",
    "itemCode": "180",
    "itemName": "#REF!",
    "dieLoadingMinutes": 35,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 20,
    "timeTakenMinutes": 55
  },
  {
    "serial": "24",
    "date": "10/23/26",
    "supervisor": "SURYA",
    "shift": "A",
    "itemCode": "132",
    "itemName": "#REF!",
    "dieLoadingMinutes": 20,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 10,
    "timeTakenMinutes": 30
  },
  {
    "serial": "25",
    "date": "10/23/26",
    "supervisor": "SURYA",
    "shift": "A",
    "itemCode": "1260",
    "itemName": "#REF!",
    "dieLoadingMinutes": 60,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 30,
    "timeTakenMinutes": 90
  },
  {
    "serial": "26",
    "date": "10/24/26",
    "supervisor": "SARAVANA",
    "shift": "A",
    "itemCode": "1261",
    "itemName": "#REF!",
    "dieLoadingMinutes": 40,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 20,
    "timeTakenMinutes": 60
  },
  {
    "serial": "27",
    "date": "10/24/26",
    "supervisor": "RAJESH",
    "shift": "C",
    "itemCode": "180",
    "itemName": "#REF!",
    "dieLoadingMinutes": 25,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 25,
    "timeTakenMinutes": 50
  },
  {
    "serial": "28",
    "date": "10/26/26",
    "supervisor": "RAVI",
    "shift": "B",
    "itemCode": "1291",
    "itemName": "#REF!",
    "dieLoadingMinutes": 39,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 15,
    "timeTakenMinutes": 54
  },
  {
    "serial": "29",
    "date": "10/28/26",
    "supervisor": "RAJESH",
    "shift": "B",
    "itemCode": "223",
    "itemName": "#REF!",
    "dieLoadingMinutes": 30,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 25,
    "timeTakenMinutes": 55
  },
  {
    "serial": "30",
    "date": "10/31/26",
    "supervisor": "SARAVANA",
    "shift": "B",
    "itemCode": "2200",
    "itemName": "#REF!",
    "dieLoadingMinutes": 30,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 15,
    "timeTakenMinutes": 45
  },
  {
    "serial": "TOTAL",
    "date": "",
    "supervisor": "",
    "shift": "",
    "itemCode": "",
    "itemName": "",
    "dieLoadingMinutes": 624,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 400,
    "timeTakenMinutes": 1024
  },
  {
    "serial": "AVERAGE TIME TAKEN",
    "date": "",
    "supervisor": "",
    "shift": "",
    "itemCode": "",
    "itemName": "",
    "dieLoadingMinutes": 24.96,
    "preheatingMinutes": 0,
    "autoSprayerSetupMinutes": 0,
    "startupMinutes": 16,
    "timeTakenMinutes": 40.96
  },
  {
    "serial": "PREPARED BY:-                                                                                                                              APPROVED BY:-",
    "date": "",
    "supervisor": "",
    "shift": "",
    "itemCode": "",
    "itemName": "",
    "dieLoadingMinutes": null,
    "preheatingMinutes": null,
    "autoSprayerSetupMinutes": null,
    "startupMinutes": null,
    "timeTakenMinutes": null
  }
];

/** Excel error text stays stored and is not shown. */
export function changeoverItemName(name: string): string {
  return name.trim().startsWith("#") ? "" : name;
}

/** The signature footer is not a changeover row. Totals with minutes stay. */
export function isChangeoverEntry(row: DieChangeoverRow): boolean {
  return Boolean(
    row.date
    || row.itemCode
    || row.itemName
    || row.dieLoadingMinutes != null
    || row.preheatingMinutes != null
    || row.autoSprayerSetupMinutes != null
    || row.startupMinutes != null
    || row.timeTakenMinutes != null,
  );
}
