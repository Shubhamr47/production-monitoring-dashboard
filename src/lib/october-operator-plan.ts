/* Extracted from the October client workbooks. Blank cells are omitted. Excel error text is kept. */
export type OperatorMachinePlan = {
  machine: string;
  plan: number | null;
  actual: number | null;
};

export type OctoberOperatorPlan = {
  serial: number | null;
  name: string;
  rejection: number | null;
  machines: OperatorMachinePlan[];
};

export const OCTOBER_OPERATOR_PLAN: OctoberOperatorPlan[] = [
  {
    "serial": 1,
    "name": "BABULAL",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 288,
        "actual": 258
      },
      {
        "machine": "150T",
        "plan": 768,
        "actual": 660
      },
      {
        "machine": "180T",
        "plan": 630,
        "actual": 341
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 1230,
        "actual": 1160
      }
    ]
  },
  {
    "serial": 2,
    "name": "BANTI",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 720,
        "actual": 770
      },
      {
        "machine": "150T",
        "plan": 15112,
        "actual": 12089
      },
      {
        "machine": "180T",
        "plan": 600,
        "actual": 447
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 0,
        "actual": 0
      }
    ]
  },
  {
    "serial": 3,
    "name": "BAPAN",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 2520,
        "actual": 1907
      },
      {
        "machine": "150T",
        "plan": 345,
        "actual": 345
      },
      {
        "machine": "180T",
        "plan": 5149,
        "actual": 3680
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 0,
        "actual": 0
      }
    ]
  },
  {
    "serial": 4,
    "name": "BIKRAM",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 720,
        "actual": 920
      },
      {
        "machine": "150T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "180T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 0,
        "actual": 0
      }
    ]
  },
  {
    "serial": 5,
    "name": "CHAITRA",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 12831,
        "actual": 11905
      },
      {
        "machine": "150T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "180T",
        "plan": 798,
        "actual": 662
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 0,
        "actual": 0
      }
    ]
  },
  {
    "serial": 6,
    "name": "CHANDAN",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 3679,
        "actual": 2835
      },
      {
        "machine": "150T",
        "plan": 5469,
        "actual": 4283
      },
      {
        "machine": "180T",
        "plan": 2038,
        "actual": 1925
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 0,
        "actual": 0
      }
    ]
  },
  {
    "serial": 7,
    "name": "CHURAN",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 14882,
        "actual": 10788
      },
      {
        "machine": "150T",
        "plan": 660,
        "actual": 614
      },
      {
        "machine": "180T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 480,
        "actual": 393
      }
    ]
  },
  {
    "serial": 8,
    "name": "JKDAS",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 2958,
        "actual": 2375
      },
      {
        "machine": "150T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "180T",
        "plan": 7273,
        "actual": 5439
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 1620,
        "actual": 974
      }
    ]
  },
  {
    "serial": 9,
    "name": "JUNMONI",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 17782,
        "actual": 14358
      },
      {
        "machine": "150T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "180T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 0,
        "actual": 0
      }
    ]
  },
  {
    "serial": 10,
    "name": "MINTU",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 540,
        "actual": 540
      },
      {
        "machine": "150T",
        "plan": 900,
        "actual": 865
      },
      {
        "machine": "180T",
        "plan": 768,
        "actual": 749
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 0,
        "actual": 0
      }
    ]
  },
  {
    "serial": 11,
    "name": "NINGAPPA",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 1200,
        "actual": 1062
      },
      {
        "machine": "150T",
        "plan": 840,
        "actual": 535
      },
      {
        "machine": "180T",
        "plan": 2772,
        "actual": 2049
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 0,
        "actual": 0
      }
    ]
  },
  {
    "serial": 12,
    "name": "PRADEEP",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 1080,
        "actual": 636
      },
      {
        "machine": "150T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "180T",
        "plan": 1929,
        "actual": 1293
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 0,
        "actual": 0
      }
    ]
  },
  {
    "serial": 13,
    "name": "RAHUL",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 4956,
        "actual": 3982
      },
      {
        "machine": "150T",
        "plan": 8652,
        "actual": 7418
      },
      {
        "machine": "180T",
        "plan": 2642,
        "actual": 2247
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 0,
        "actual": 0
      }
    ]
  },
  {
    "serial": 14,
    "name": "SANTHOSH",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 864,
        "actual": 822
      },
      {
        "machine": "150T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "180T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 1470,
        "actual": 879
      }
    ]
  },
  {
    "serial": 15,
    "name": "SINTU",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 1080,
        "actual": 794
      },
      {
        "machine": "150T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "180T",
        "plan": 630,
        "actual": 325
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 0,
        "actual": 0
      }
    ]
  },
  {
    "serial": 16,
    "name": "SUDHARSAN",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 4938,
        "actual": 2823
      },
      {
        "machine": "150T",
        "plan": 6432,
        "actual": 5114
      },
      {
        "machine": "180T",
        "plan": 4022,
        "actual": 3009
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 0,
        "actual": 0
      }
    ]
  },
  {
    "serial": 17,
    "name": "SUNNY",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 7208,
        "actual": 5225
      },
      {
        "machine": "150T",
        "plan": 2359,
        "actual": 1825
      },
      {
        "machine": "180T",
        "plan": 2208,
        "actual": 1702
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 0,
        "actual": 0
      }
    ]
  },
  {
    "serial": 18,
    "name": "SWAMY",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 1860,
        "actual": 1577
      },
      {
        "machine": "150T",
        "plan": 3828,
        "actual": 3292
      },
      {
        "machine": "180T",
        "plan": 3366,
        "actual": 2706
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 0,
        "actual": 0
      }
    ]
  },
  {
    "serial": 19,
    "name": "SWORJITH",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 1200,
        "actual": 1022
      },
      {
        "machine": "150T",
        "plan": 828,
        "actual": 709
      },
      {
        "machine": "180T",
        "plan": 4002,
        "actual": 2806
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 0,
        "actual": 0
      }
    ]
  },
  {
    "serial": 20,
    "name": "INDRAJ",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "150T",
        "plan": 15295,
        "actual": 12037
      },
      {
        "machine": "180T",
        "plan": 5246,
        "actual": 3828
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 0,
        "actual": 0
      }
    ]
  },
  {
    "serial": 21,
    "name": "ABHIJIT",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "150T",
        "plan": 3468,
        "actual": 2777
      },
      {
        "machine": "180T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 0,
        "actual": 0
      }
    ]
  },
  {
    "serial": 22,
    "name": "ANUSHWAYA",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "150T",
        "plan": 6856,
        "actual": 6311
      },
      {
        "machine": "180T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 0,
        "actual": 0
      }
    ]
  },
  {
    "serial": 23,
    "name": "DIBYJITH",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "150T",
        "plan": 2568,
        "actual": 2092
      },
      {
        "machine": "180T",
        "plan": 696,
        "actual": 587
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 0,
        "actual": 0
      }
    ]
  },
  {
    "serial": 24,
    "name": "MANIKANDA",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "150T",
        "plan": 4208,
        "actual": 3449
      },
      {
        "machine": "180T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 0,
        "actual": 0
      }
    ]
  },
  {
    "serial": 25,
    "name": "SANDEEP",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "150T",
        "plan": 2930,
        "actual": 2398
      },
      {
        "machine": "180T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 0,
        "actual": 0
      }
    ]
  },
  {
    "serial": 26,
    "name": "KARAN",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "150T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "180T",
        "plan": 5410,
        "actual": 3896
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 150,
        "actual": 47
      }
    ]
  },
  {
    "serial": 27,
    "name": "MUKESH",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "150T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "180T",
        "plan": 15972,
        "actual": 13100
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 0,
        "actual": 0
      }
    ]
  },
  {
    "serial": 28,
    "name": "ROBIN",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "150T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "180T",
        "plan": 630,
        "actual": 451
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 750,
        "actual": 730
      }
    ]
  },
  {
    "serial": 29,
    "name": "UTTAM",
    "rejection": null,
    "machines": [
      {
        "machine": "120T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "150T",
        "plan": 0,
        "actual": 0
      },
      {
        "machine": "180T",
        "plan": 630,
        "actual": 337
      },
      {
        "machine": "420/1T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "420/2T",
        "plan": null,
        "actual": null
      },
      {
        "machine": "800T",
        "plan": 0,
        "actual": 0
      }
    ]
  }
];
