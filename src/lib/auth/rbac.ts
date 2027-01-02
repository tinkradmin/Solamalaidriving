import { UserRole } from "@/types/crm";

export type CrmAction =
  | "dashboard:admin"
  | "dashboard:manager"
  | "enquiries:read"
  | "enquiries:write"
  | "admissions:read"
  | "admissions:write"
  | "admissions:edit"
  | "admissions:delete"
  | "payments:read"
  | "payments:create"
  | "payments:delete"
  | "classes:read"
  | "classes:write"
  | "classes:complete"
  | "tracking:read"
  | "tracking:write"
  | "staff:read"
  | "staff:write"
  | "attendance:write"
  | "payroll:read"
  | "payroll:manage"
  | "vehicles:read"
  | "vehicles:write"
  | "vehicles:status"
  | "vehicles:rc"
  | "vehicles:logs"
  | "finance:read"
  | "finance:write"
  | "finance:delete"
  | "settings:read"
  | "settings:write"
  | "accounts:read"
  | "accounts:write"
  | "audit:read";

const ADMIN_ACTIONS: CrmAction[] = [
  "dashboard:admin",
  "dashboard:manager",
  "enquiries:read",
  "enquiries:write",
  "admissions:read",
  "admissions:write",
  "admissions:edit",
  "payments:read",
  "payments:create",
  "payments:delete",
  "classes:read",
  "classes:write",
  "classes:complete",
  "tracking:read",
  "tracking:write",
  "staff:read",
  "attendance:write",
  "payroll:read",
  "payroll:manage",
  "vehicles:read",
  "vehicles:status",
  "vehicles:logs",
  "finance:read",
  "finance:write",
  "finance:delete",
  "settings:read",
  "settings:write",
  "audit:read",
];

const MANAGER_ACTIONS: CrmAction[] = [
  "dashboard:manager",
  "admissions:read",
  "admissions:edit",
  "admissions:delete",
  "payments:read",
  "payments:create",
  "classes:read",
  "classes:complete",
  "tracking:read",
  "staff:read",
  "staff:write",
  "attendance:write",
  "payroll:read",
  "vehicles:read",
  "vehicles:write",
  "vehicles:status",
  "vehicles:rc",
  "vehicles:logs",
  "accounts:read",
  "accounts:write",
];

const ROLE_ACTIONS: Record<UserRole, Set<CrmAction>> = {
  owner: new Set<CrmAction>([...ADMIN_ACTIONS, ...MANAGER_ACTIONS]),
  admin: new Set<CrmAction>(ADMIN_ACTIONS),
  manager: new Set<CrmAction>(MANAGER_ACTIONS),
};

export function hasPermission(role: UserRole, action: CrmAction): boolean {
  return ROLE_ACTIONS[role]?.has(action) ?? false;
}

const ROUTE_ROLE_ACCESS: Array<{ prefix: string; roles: UserRole[] }> = [
  { prefix: "/dashboard", roles: ["owner", "admin"] },
  { prefix: "/enquiries", roles: ["owner", "admin"] },
  { prefix: "/finance", roles: ["owner", "admin"] },
  { prefix: "/settings", roles: ["owner", "admin", "manager"] },
  { prefix: "/manager", roles: ["owner", "admin", "manager"] },
  { prefix: "/admissions", roles: ["owner", "admin", "manager"] },
  { prefix: "/classes", roles: ["owner", "admin", "manager"] },
  { prefix: "/tracking", roles: ["owner", "admin", "manager"] },
  { prefix: "/vehicles", roles: ["owner", "admin", "manager"] },
  { prefix: "/reports", roles: ["owner", "admin", "manager"] },
];

export function canRoleAccessRoute(role: UserRole, pathname: string): boolean {
  const match = ROUTE_ROLE_ACCESS.find((item) => pathname.startsWith(item.prefix));
  if (!match) return true;
  return match.roles.includes(role);
}

export function defaultHomeForRole(role: UserRole): string {
  return role === "manager" ? "/manager" : "/dashboard";
}
