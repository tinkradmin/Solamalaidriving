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

const ROLE_ACTIONS: Record<UserRole, Set<CrmAction>> = {
  admin: new Set<CrmAction>(ADMIN_ACTIONS),
  manager: new Set<CrmAction>([
    ...ADMIN_ACTIONS,
    "admissions:delete",
    "staff:write",
    "vehicles:write",
    "vehicles:rc",
  ]),
  owner: new Set<CrmAction>([
    "dashboard:manager",
    "staff:read",
    "staff:write",
    "attendance:write",
    "vehicles:read",
    "vehicles:write",
    "vehicles:status",
    "vehicles:rc",
    "vehicles:logs",
    "accounts:read",
    "accounts:write",
  ]),
};

export function hasPermission(role: UserRole, action: CrmAction): boolean {
  return ROLE_ACTIONS[role]?.has(action) ?? false;
}

const ROUTE_ROLE_ACCESS: Array<{ prefix: string; roles: UserRole[] }> = [
  { prefix: "/dashboard", roles: ["admin", "manager"] },
  { prefix: "/enquiries", roles: ["admin", "manager"] },
  { prefix: "/finance", roles: ["admin", "manager"] },
  { prefix: "/admissions", roles: ["admin", "manager"] },
  { prefix: "/classes", roles: ["admin", "manager"] },
  { prefix: "/tracking", roles: ["admin", "manager"] },
  { prefix: "/vehicles", roles: ["admin", "manager", "owner"] },
  { prefix: "/reports", roles: ["admin", "manager", "owner"] },
  { prefix: "/settings", roles: ["admin", "manager", "owner"] },
  { prefix: "/manager", roles: ["admin", "manager"] },
];

export function canRoleAccessRoute(role: UserRole, pathname: string): boolean {
  const match = ROUTE_ROLE_ACCESS.find((item) => pathname.startsWith(item.prefix));
  if (!match) return true;
  return match.roles.includes(role);
}

export function defaultHomeForRole(role: UserRole): string {
  return role === "owner" ? "/reports" : "/dashboard";
}
