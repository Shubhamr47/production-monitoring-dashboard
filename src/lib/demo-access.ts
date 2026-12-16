export type DemoRole = "supervisor" | "manager" | "hod";

export const DEMO_SESSION_STORAGE_KEY = "hpdc_demo_session_v1";

export const APP_PATHS = ["/", "/production", "/machines", "/downtime", "/quality", "/operators", "/reports"] as const;

export type AppPath = (typeof APP_PATHS)[number];

export type DemoAccount = {
  username: string;
  password: string;
  role: DemoRole;
  displayName: string;
};

export type DemoSession = {
  username: string;
  role: DemoRole;
  displayName: string;
};

/** Demo-only accounts. Passwords are not a security control. */
export const DEMO_ACCOUNTS: DemoAccount[] = [
  { username: "supervisor", password: "supervisor", role: "supervisor", displayName: "Shift Supervisor" },
  { username: "manager", password: "manager", role: "manager", displayName: "Production Manager" },
  { username: "hod", password: "hod", role: "hod", displayName: "Head of Department" },
];

export const ROLE_ACCESS: Record<
  DemoRole,
  {
    label: string;
    navLabel: string;
    dashboardTitle: string;
    dashboardDescription: string;
    pages: readonly AppPath[];
  }
> = {
  supervisor: {
    label: "Supervisor",
    navLabel: "Daily operations",
    dashboardTitle: "Daily Operations",
    dashboardDescription: "Daily production and machine status.",
    pages: ["/", "/production", "/machines", "/downtime"],
  },
  manager: {
    label: "Manager",
    navLabel: "Production monitoring",
    dashboardTitle: "Production Monitoring",
    dashboardDescription: "Plant production, quality, and reports.",
    pages: ["/", "/production", "/machines", "/quality", "/downtime", "/operators", "/reports"],
  },
  hod: {
    label: "HOD",
    navLabel: "Plant performance",
    dashboardTitle: "Plant Performance",
    dashboardDescription: "Plant performance.",
    pages: ["/", "/production", "/machines", "/quality", "/downtime", "/reports"],
  },
};

export function isDemoRole(value: string): value is DemoRole {
  return value === "supervisor" || value === "manager" || value === "hod";
}

export function authenticateDemo(username: string, password: string): DemoSession | null {
  const name = username.trim().toLowerCase();
  const account = DEMO_ACCOUNTS.find((item) => item.username === name && item.password === password);
  if (!account) return null;
  return { username: account.username, role: account.role, displayName: account.displayName };
}

export function readDemoSession(): DemoSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(DEMO_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DemoSession>;
    if (!parsed.username || !parsed.role || !isDemoRole(parsed.role)) return null;
    const account = DEMO_ACCOUNTS.find((item) => item.username === parsed.username && item.role === parsed.role);
    if (!account) return null;
    return { username: account.username, role: account.role, displayName: account.displayName };
  } catch {
    return null;
  }
}

export function writeDemoSession(session: DemoSession | null) {
  if (typeof window === "undefined") return;
  try {
    if (!session) localStorage.removeItem(DEMO_SESSION_STORAGE_KEY);
    else localStorage.setItem(DEMO_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    /* the in-memory session still applies for this view */
  }
}

export function pageAllowed(role: DemoRole, pathname: string) {
  if (!(APP_PATHS as readonly string[]).includes(pathname)) return true;
  return ROLE_ACCESS[role].pages.includes(pathname as AppPath);
}

/** Where to send this session, or null when the current path may render. */
export function redirectTargetForSession(session: DemoSession | null, pathname: string): "/" | "/login" | null {
  if (!session) return pathname === "/login" ? null : "/login";
  if (pathname === "/login" || !pageAllowed(session.role, pathname)) {
    return pathname === "/" ? null : "/";
  }
  return null;
}

export function permissionsForRole(role: DemoRole) {
  const canEdit = role === "manager" || role === "hod";
  const canAdd = role === "supervisor";
  return {
    addRecords: canAdd,
    editRecords: canEdit,
    deleteRecords: false,
    exportRecords: canEdit,
    importRecords: canAdd,
    editProduction: canEdit,
    editConsumables: canEdit,
  };
}

export type DemoPermissions = ReturnType<typeof permissionsForRole>;

export const lockedPermissions: DemoPermissions = {
  addRecords: false,
  editRecords: false,
  deleteRecords: false,
  exportRecords: false,
  importRecords: false,
  editProduction: false,
  editConsumables: false,
};
