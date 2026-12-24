import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { CrmDatabase } from "@/lib/data/seed-data";
import { createSeedDatabase } from "@/lib/data/seed-data";
import type { SchoolSettings, UserAccount } from "@/types/crm";

/**
 * Supabase (Postgres) persistence for the CRM.
 *
 * The business logic in store.ts works on one in-memory `CrmDatabase`. This module loads that
 * object from Postgres (`crm_load_all`) and writes back only the rows that changed
 * (`crm_apply_changes`, one transaction). Tables mirror the TypeScript types 1:1; see
 * supabase/migrations/002_app_data_model.sql.
 *
 * Not stored through the generic path:
 *   - users          -> public.users_profile + Supabase Auth (invite / delete via the admin API)
 *   - schoolSettings -> public.school_settings (single row, id = 1)
 */

type CollectionKey = Exclude<keyof CrmDatabase, "users" | "schoolSettings">;

interface TableSpec {
  key: CollectionKey;
  table: string;
  pk: string; // camelCase field name of the primary key
  fields: string[]; // camelCase fields persisted as columns (snake_case in SQL)
  /** Fields holding JSON documents (kept as-is, never key-converted). */
  json?: string[];
  /** The app prepends new rows (unshift) for these collections. */
  newestFirst: boolean;
}

export const TABLES: TableSpec[] = [
  {
    key: "courses",
    table: "courses",
    pk: "id",
    newestFirst: false,
    fields: [
      "id", "code", "name", "feeAmount", "theorySessions", "simulatorSessions",
      "onroadSessions", "sessionDurationMins", "isPopular", "active",
    ],
  },
  {
    key: "reminderTemplates",
    table: "reminder_templates",
    pk: "id",
    newestFirst: false,
    fields: ["id", "name", "channel", "triggerOffsetHours", "body", "active"],
  },
  {
    key: "enquiries",
    table: "enquiries",
    pk: "id",
    newestFirst: true,
    fields: [
      "id", "prospectName", "mobile", "email", "address", "inquiryFor", "inquiryType",
      "followUpDate", "enquiryDate", "courseInterest", "source", "notes", "status",
      "assignedTo", "createdAt",
    ],
  },
  {
    key: "followUps",
    table: "follow_ups",
    pk: "id",
    newestFirst: false,
    fields: [
      "id", "enquiryId", "studentId", "prospectName", "mobile", "courseInterest", "dueDate",
      "dueTime", "assignedUser", "templateName", "notes", "responseNotes", "followUpStage",
      "status", "completedAt",
    ],
  },
  {
    key: "messageLogs",
    table: "message_logs",
    pk: "id",
    newestFirst: true,
    fields: [
      "id", "followUpId", "enquiryId", "studentId", "channel", "recipient", "templateName",
      "messageBody", "scheduledAt", "providerStatus", "providerResponse", "createdAt",
    ],
  },
  {
    key: "students",
    table: "students",
    pk: "id",
    newestFirst: true,
    fields: [
      "id", "registerNumber", "fullName", "mobile", "email", "sharedFamilyNumber", "address",
      "admissionDate", "status", "enquiryId", "notes",
    ],
  },
  {
    key: "admissions",
    table: "admissions",
    pk: "id",
    newestFirst: true,
    fields: [
      "id", "studentId", "courseId", "courseName", "admissionDate", "courseFee", "discount",
      "totalPayable", "amountPaid", "balance", "status", "enquiryId", "notes",
    ],
  },
  {
    key: "feePayments",
    table: "fee_payments",
    pk: "id",
    newestFirst: true,
    fields: [
      "id", "studentId", "admissionId", "studentName", "registerNumber", "amount",
      "paymentDate", "paymentMode", "receiptNumber", "referenceNumber", "remarks", "recordedBy",
    ],
  },
  {
    key: "staff",
    table: "staff",
    pk: "id",
    newestFirst: false,
    fields: [
      "id", "fullName", "designation", "isTutor", "mobile", "email", "address", "joiningDate",
      "baseSalary", "status", "photoUrl", "drivingLicenseNumber", "drivingLicensePhotoUrl",
      "drivingLicenseFileName",
    ],
  },
  {
    key: "attendance",
    table: "staff_attendance",
    pk: "id",
    newestFirst: false,
    fields: [
      "id", "staffId", "staffName", "designation", "attendanceDate", "status", "checkIn",
      "checkOut", "remarks",
    ],
  },
  {
    key: "payroll",
    table: "payroll_payslips",
    pk: "id",
    newestFirst: false,
    fields: [
      "id", "staffId", "staffName", "designation", "periodMonth", "baseSalary", "workingDays",
      "presentDays", "incentives", "deductions", "advances", "netPayable", "status",
      "approvedBy", "approvedAt",
    ],
  },
  {
    key: "vehicles",
    table: "vehicles",
    pk: "id",
    newestFirst: false,
    fields: [
      "id", "registrationNumber", "model", "vehicleType", "status", "currentOdometer",
      "assignedTutorId", "assignedTutorName", "insuranceExpiry", "permitExpiry", "photoUrl",
      "rcBookFileName", "rcBookUrl",
    ],
  },
  {
    key: "vehicleLogs",
    table: "vehicle_logs",
    pk: "id",
    newestFirst: true,
    fields: [
      "id", "vehicleId", "registrationNumber", "model", "logDate", "driverStaffId",
      "driverName", "startOdometer", "endOdometer", "distanceKm", "purpose", "fuelLiters",
      "fuelCost", "maintenanceNote", "remarks",
    ],
  },
  {
    key: "classBookings",
    table: "class_bookings",
    pk: "id",
    newestFirst: true,
    json: ["history"],
    fields: [
      "id", "studentId", "studentName", "registerNumber", "bookingDate", "timeSlot",
      "classType", "sessionNumber", "totalSessionsForType", "tutorStaffId", "tutorName",
      "vehicleId", "vehicleLabel", "status", "remarks", "history",
    ],
  },
  {
    key: "courseProgress",
    table: "course_progress",
    pk: "studentId",
    newestFirst: true,
    fields: [
      "studentId", "studentName", "registerNumber", "courseName", "theoryRequired",
      "theoryCompleted", "simulatorRequired", "simulatorCompleted", "onroadRequired",
      "onroadCompleted", "llrStatus", "llrNumber", "llrDate", "llrExpiryDate", "dlStatus",
      "dlNumber", "dlScheduledDate", "dlDate",
    ],
  },
  {
    key: "documents",
    table: "documents",
    pk: "id",
    newestFirst: true,
    fields: [
      "id", "studentId", "documentType", "fileName", "fileType", "storagePath", "uploadedBy",
      "uploadedAt",
    ],
  },
  {
    key: "incomeExpenses",
    table: "income_expenses",
    pk: "id",
    newestFirst: true,
    fields: [
      "id", "transactionType", "category", "amount", "transactionDate", "paymentMode",
      "referenceNumber", "description", "feePaymentId", "createdBy",
    ],
  },
  {
    key: "auditLogs",
    table: "audit_logs",
    pk: "id",
    newestFirst: true,
    fields: [
      "id", "actorName", "actorRole", "action", "entityType", "entityId", "details", "createdAt",
    ],
  },
];

const SETTINGS_FIELDS: Array<keyof SchoolSettings> = [
  "schoolName", "branchName", "rtoCode", "phone", "address", "workingHours",
  "defaultTheoryCount", "defaultSimulatorCount", "defaultOnroadCount",
  "allowVariablePackages", "nextDayClassReminder", "feeDueReminder", "reminderDispatchTime",
];

// ---------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------

let cachedClient: SupabaseClient | null = null;

export function isSupabaseBackendEnabled(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  return Boolean(url && anon && url.startsWith("http"));
}

/** Service-role client. Server-only: bypasses RLS, never import from client components. */
export function getServiceClient(): SupabaseClient {
  if (cachedClient) return cachedClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is not set. Add it to the server environment (never expose it to the browser)."
    );
  }
  cachedClient = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cachedClient;
}

// ---------------------------------------------------------------------------
// Row <-> object mapping
// ---------------------------------------------------------------------------

const toSnake = (s: string) => s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

type Row = Record<string, unknown>;

function toRow(spec: TableSpec, obj: Record<string, unknown>): Row {
  const row: Row = {};
  for (const f of spec.fields) {
    const v = obj[f];
    row[toSnake(f)] = v === undefined ? null : v;
  }
  return row;
}

function fromRow(spec: TableSpec, row: Row): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  for (const f of spec.fields) {
    const v = row[toSnake(f)];
    // SQL NULL -> property absent, so optional (`?:`) fields behave as they do in the app.
    if (v !== null && v !== undefined) obj[f] = v;
  }
  return obj;
}

// ---------------------------------------------------------------------------
// Snapshot / diff
// ---------------------------------------------------------------------------

export interface Snapshot {
  tables: Record<string, Map<string, string>>;
  settings: string;
  users: Map<string, string>;
}

function userKey(u: UserAccount): string {
  return JSON.stringify([u.id, u.email, u.fullName, u.mobile, u.role, u.branch, u.status, u.lastLoginAt]);
}

function settingsKey(s: SchoolSettings): string {
  return JSON.stringify(SETTINGS_FIELDS.map((f) => s[f]));
}

export function snapshotDb(db: CrmDatabase): Snapshot {
  const tables: Snapshot["tables"] = {};
  for (const spec of TABLES) {
    const m = new Map<string, string>();
    for (const item of db[spec.key] as unknown as Array<Record<string, unknown>>) {
      m.set(String(item[spec.pk]), JSON.stringify(toRow(spec, item)));
    }
    tables[spec.table] = m;
  }
  return {
    tables,
    settings: settingsKey(db.schoolSettings),
    users: new Map(db.users.map((u) => [u.id, userKey(u)])),
  };
}

interface TableChanges {
  upserts: Row[];
  deletes: string[];
}

export function diffTables(prev: Snapshot, db: CrmDatabase): Record<string, TableChanges> {
  const out: Record<string, TableChanges> = {};
  for (const spec of TABLES) {
    const before = prev.tables[spec.table] ?? new Map<string, string>();
    const items = db[spec.key] as unknown as Array<Record<string, unknown>>;
    const seen = new Set<string>();
    const upserts: Row[] = [];

    // Arrays that the app prepends to are stored newest-first; walk them oldest-first so the
    // insertion counter (seq) ends up ordered the same way the array was.
    const ordered = spec.newestFirst ? [...items].reverse() : items;
    for (const item of ordered) {
      const id = String(item[spec.pk]);
      seen.add(id);
      const row = toRow(spec, item);
      if (before.get(id) !== JSON.stringify(row)) upserts.push(row);
    }

    const deletes: string[] = [];
    for (const id of before.keys()) {
      if (!seen.has(id)) deletes.push(id);
    }

    if (upserts.length || deletes.length) out[spec.table] = { upserts, deletes };
  }
  return out;
}

// ---------------------------------------------------------------------------
// Load
// ---------------------------------------------------------------------------

function mapUser(r: Row): UserAccount {
  return {
    id: String(r.id),
    email: String(r.email ?? ""),
    fullName: String(r.full_name ?? ""),
    mobile: String(r.mobile ?? ""),
    role: r.role === "admin" ? "admin" : "manager",
    branch: String(r.branch ?? ""),
    status: r.status === "inactive" ? "inactive" : "active",
    lastLoginAt: r.last_login_at ? String(r.last_login_at) : "",
  };
}

function mapSettings(r: Row): SchoolSettings {
  const s: Record<string, unknown> = {};
  for (const f of SETTINGS_FIELDS) s[f] = r[toSnake(f)];
  return s as unknown as SchoolSettings;
}

function fail(what: string, error: { message: string } | null): never {
  throw new Error(`Supabase ${what} failed: ${error?.message ?? "unknown error"}`);
}

/** Builds the in-memory database from the raw rows returned by Postgres. */
export function hydrateDb(
  payload: Record<string, Row[]>,
  userRows: Row[],
  settingsRowData: Row | null,
  defaultSettings: SchoolSettings
): CrmDatabase {
  const db = {
    users: userRows.map(mapUser),
    schoolSettings: settingsRowData ? mapSettings(settingsRowData) : defaultSettings,
  } as CrmDatabase;
  for (const spec of TABLES) {
    (db as unknown as Record<string, unknown>)[spec.key] = (payload[spec.table] ?? []).map((r) =>
      fromRow(spec, r)
    );
  }
  return db;
}

export async function loadDbFromSupabase(): Promise<CrmDatabase> {
  const sb = getServiceClient();
  const [all, usersRes, settingsRes] = await Promise.all([
    sb.rpc("crm_load_all"),
    sb.from("users_profile").select("*").order("created_at", { ascending: true }),
    sb.from("school_settings").select("*").eq("id", 1).maybeSingle(),
  ]);
  if (all.error) fail("load (crm_load_all)", all.error);
  if (usersRes.error) fail("load users_profile", usersRes.error);
  if (settingsRes.error) fail("load school_settings", settingsRes.error);

  const seed = createSeedDatabase();
  const db = hydrateDb(
    (all.data ?? {}) as Record<string, Row[]>,
    (usersRes.data ?? []) as Row[],
    (settingsRes.data as Row | null) ?? null,
    seed.schoolSettings
  );

  // First run on an empty project: install the school profile, course catalogue and reminder
  // templates. Fixed ids make this idempotent if two requests race to do it.
  if (!settingsRes.data || db.courses.length === 0 || db.reminderTemplates.length === 0) {
    const before = snapshotDb(db);
    if (db.courses.length === 0) db.courses = seed.courses;
    if (db.reminderTemplates.length === 0) db.reminderTemplates = seed.reminderTemplates;
    await applyChanges(diffTables(before, db));
    if (!settingsRes.data) {
      const { error } = await sb.from("school_settings").upsert(settingsRow(db.schoolSettings));
      if (error) fail("bootstrap school_settings", error);
    }
  }

  return db;
}

// ---------------------------------------------------------------------------
// Persist
// ---------------------------------------------------------------------------

function settingsRow(s: SchoolSettings): Row {
  const row: Row = { id: 1, updated_at: new Date().toISOString() };
  for (const f of SETTINGS_FIELDS) row[toSnake(f)] = s[f];
  return row;
}

async function applyChanges(changes: Record<string, TableChanges>): Promise<void> {
  if (Object.keys(changes).length === 0) return;
  const { error } = await getServiceClient().rpc("crm_apply_changes", { changes });
  if (error) fail("write (crm_apply_changes)", error);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function persistUsers(prev: Snapshot, db: CrmDatabase): Promise<void> {
  const sb = getServiceClient();
  const currentIds = new Set(db.users.map((u) => u.id));

  // Removed accounts: deleting the auth user cascades to users_profile.
  for (const id of prev.users.keys()) {
    if (!currentIds.has(id) && UUID_RE.test(id)) {
      const { error } = await sb.auth.admin.deleteUser(id);
      if (error) fail(`delete auth user ${id}`, error);
    }
  }

  for (const u of db.users) {
    const before = prev.users.get(u.id);
    if (before === userKey(u)) continue;

    if (before === undefined) {
      // New account: invite by email (creates the auth user and sends a set-password link).
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
      const { data, error } = await sb.auth.admin.inviteUserByEmail(u.email, {
        redirectTo: siteUrl ? `${siteUrl.replace(/\/$/, "")}/reset-password` : undefined,
        data: { full_name: u.fullName },
      });
      if (error || !data.user) fail(`invite ${u.email}`, error ?? { message: "no user returned" });
      u.id = data.user.id; // the in-memory record now carries the real auth id
      const { error: insErr } = await sb.from("users_profile").upsert({
        id: u.id,
        email: u.email,
        full_name: u.fullName,
        mobile: u.mobile || null,
        role: u.role,
        branch: u.branch,
        status: u.status,
      });
      if (insErr) fail(`create profile for ${u.email}`, insErr);
    } else {
      const { error } = await sb
        .from("users_profile")
        .update({
          full_name: u.fullName,
          mobile: u.mobile || null,
          role: u.role,
          branch: u.branch,
          status: u.status,
          last_login_at: u.lastLoginAt || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", u.id);
      if (error) fail(`update user ${u.email}`, error);
    }
  }
}

/** Writes everything that differs between `prev` (taken before the change) and `db`. */
export async function persistDbChanges(prev: Snapshot, db: CrmDatabase): Promise<void> {
  await persistUsers(prev, db);

  if (settingsKey(db.schoolSettings) !== prev.settings) {
    const { error } = await getServiceClient()
      .from("school_settings")
      .upsert(settingsRow(db.schoolSettings));
    if (error) fail("write school_settings", error);
  }

  await applyChanges(diffTables(prev, db));
}
