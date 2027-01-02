import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { getDataDir, getDbFilePath, switchToTempDataDir } from "@/lib/data/paths";
import {
  isRemoteStoreEnabled,
  loadRemoteDb,
  saveRemoteDb,
  uploadRemoteMedia,
} from "@/lib/data/remote-store";
import {
  AVENUES_MANAGER_ACCOUNT,
  CrmDatabase,
  createSeedDatabase,
  DEFAULT_COURSES,
} from "@/lib/data/seed-data";
import {
  Admission,
  AttendanceStatus,
  AuditLogEntry,
  BookingStatus,
  ClassBooking,
  ClassType,
  CoursePackage,
  CourseProgress,
  DlStatus,
  Enquiry,
  EnquiryStatus,
  FeePayment,
  FollowUp,
  IncomeExpenseEntry,
  LlrStatus,
  MessageLog,
  PaymentMode,
  ReminderTemplate,
  SchoolSettings,
  StaffAttendanceRecord,
  StaffMember,
  Student,
  StudentDocument,
  UserAccount,
  UserRole,
  Vehicle,
  VehicleLog,
} from "@/types/crm";
import { addDaysIsoDate, currentMonthKey, doTimeSlotsOverlap, formatDateDisplay, isClassSlotInPast, normalizeMobile, todayIsoDate } from "@/lib/format";
import type {
  ParsedStudentImportRow,
  StudentImportRowError,
} from "@/lib/import/student-excel";

export const FOLLOW_UP_STAGES: Array<{
  stage: 1 | 2 | 3 | 4;
  offsetDays: number;
  label: string;
}> = [
    { stage: 1, offsetDays: 3, label: "First Follow-up" },
    { stage: 2, offsetDays: 6, label: "Second Follow-up" },
    { stage: 3, offsetDays: 9, label: "Third Follow-up" },
    { stage: 4, offsetDays: 12, label: "Fourth Follow-up" },
  ];

function computeFollowUpStatus(
  dueDate: string,
  today: string
): "Overdue" | "Due Today" | "Upcoming" {
  if (dueDate < today) return "Overdue";
  if (dueDate === today) return "Due Today";
  return "Upcoming";
}

function stopPendingFollowUps(db: CrmDatabase, enquiryId: string, studentId?: string): boolean {
  let changed = false;
  db.followUps.forEach((f) => {
    if (f.enquiryId === enquiryId) {
      if (studentId && !f.studentId) {
        f.studentId = studentId;
        changed = true;
      }
      if (f.status !== "Completed" && f.status !== "Stopped") {
        f.status = "Stopped";
        changed = true;
      }
    }
  });
  return changed;
}

export function syncEnquiryFollowUpCycle(db: CrmDatabase, today = todayIsoDate()): boolean {
  let changed = false;

  // Group follow-ups once by enquiryId so syncing runs in O(E + F) instead of O(E * F)
  const followUpsByEnquiry = new Map<string, FollowUp[]>();
  for (const fu of db.followUps) {
    let list = followUpsByEnquiry.get(fu.enquiryId);
    if (!list) {
      list = [];
      followUpsByEnquiry.set(fu.enquiryId, list);
    }
    list.push(fu);
  }

  for (const enq of db.enquiries) {
    const baseDate = enq.enquiryDate || today;
    if (!enq.enquiryDate) {
      enq.enquiryDate = baseDate;
      changed = true;
    }

    const existingForEnq = followUpsByEnquiry.get(enq.id) || [];

    if (
      enq.status === "Converted" ||
      enq.status === "Not Interested" ||
      enq.status === "Unconverted"
    ) {
      for (const f of existingForEnq) {
        if (f.status !== "Completed" && f.status !== "Stopped") {
          f.status = "Stopped";
          changed = true;
        }
      }
      continue;
    }

    const hasAnyStage = existingForEnq.some((f) => f.followUpStage !== undefined);

    if (!hasAnyStage) {
      // Preserve already completed legacy follow-ups as Stage 1 if present,
      // and supersede legacy un-staged pending items with the 3/6/9/12 schedule.
      let claimedStage1Completed = false;
      for (const oldFu of existingForEnq) {
        if (oldFu.status === "Completed" && !claimedStage1Completed) {
          oldFu.followUpStage = 1;
          claimedStage1Completed = true;
          changed = true;
        } else if (oldFu.status !== "Completed" && oldFu.status !== "Stopped") {
          oldFu.status = "Stopped";
          changed = true;
        }
      }
    }

    const stageMap = new Map<number, FollowUp>();
    for (const fu of existingForEnq) {
      if (fu.followUpStage !== undefined && !stageMap.has(fu.followUpStage)) {
        stageMap.set(fu.followUpStage, fu);
      }
    }

    for (const def of FOLLOW_UP_STAGES) {
      const existingStage = stageMap.get(def.stage);
      if (!existingStage) {
        const dueDate = addDaysIsoDate(baseDate, def.offsetDays);
        const created: FollowUp = {
          id: `fu-${enq.id}-s${def.stage}`,
          enquiryId: enq.id,
          prospectName: enq.prospectName,
          mobile: enq.mobile,
          courseInterest: enq.courseInterest,
          dueDate,
          dueTime: "10:00",
          assignedUser: enq.assignedTo || "Meenakshi Sundaram",
          templateName: `${def.label} (Day ${def.offsetDays})`,
          notes: `${def.label} scheduled (${def.offsetDays} days after enquiry)`,
          followUpStage: def.stage,
          status: computeFollowUpStatus(dueDate, today),
        };
        db.followUps.push(created);
        existingForEnq.push(created);
        stageMap.set(def.stage, created);
        changed = true;
      } else if (
        existingStage.status !== "Completed" &&
        existingStage.status !== "Stopped"
      ) {
        const nextStatus = computeFollowUpStatus(existingStage.dueDate, today);
        if (existingStage.status !== nextStatus) {
          existingStage.status = nextStatus;
          changed = true;
        }
      }
    }

    for (const fu of existingForEnq) {
      if (fu.status !== "Completed" && fu.status !== "Stopped") {
        const nextStatus = computeFollowUpStatus(fu.dueDate, today);
        if (fu.status !== nextStatus) {
          fu.status = nextStatus;
          changed = true;
        }
      }
    }

    const stages = existingForEnq.filter((f) => f.followUpStage !== undefined);
    if (stages.length === 4 && stages.every((s) => s.status === "Completed")) {
      enq.status = "Unconverted";
      for (const f of existingForEnq) {
        if (f.status !== "Completed" && f.status !== "Stopped") {
          f.status = "Stopped";
          changed = true;
        }
      }
      changed = true;
    } else {
      const nextPending = stages
        .filter((s) => s.status !== "Completed" && s.status !== "Stopped")
        .sort((a, b) => (a.followUpStage ?? 9) - (b.followUpStage ?? 9))[0];
      if (nextPending) {
        if (enq.followUpDate !== nextPending.dueDate) {
          enq.followUpDate = nextPending.dueDate;
          changed = true;
        }
        if (
          (nextPending.status === "Due Today" || nextPending.status === "Overdue") &&
          enq.status === "New"
        ) {
          enq.status = "Follow-up Due";
          changed = true;
        }
      }
    }
  }

  return changed;
}

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

interface DbCacheState {
  db: CrmDatabase | null;
  mtimeMs: number;
  lastSyncedDate: string | null;
}

const globalForDb = globalThis as typeof globalThis & {
  __solamalaiDbCache?: DbCacheState;
  __solamalaiWriteQueue?: Promise<unknown>;
};

const dbCache: DbCacheState =
  globalForDb.__solamalaiDbCache ??
  (globalForDb.__solamalaiDbCache = {
    db: null,
    mtimeMs: 0,
    lastSyncedDate: null,
  });

let writeQueue: Promise<unknown> = globalForDb.__solamalaiWriteQueue ?? Promise.resolve();

function normalizeLoadedDb(db: CrmDatabase, today: string): boolean {
  let dirty = false;
  const hasLegacyCatalog =
    db.courses.length === 3 &&
    db.courses.every((c) => c.id === "crs-lmv" || c.id === "crs-combo" || c.id === "crs-2w");
  if (hasLegacyCatalog) {
    db.courses = DEFAULT_COURSES.map((c) => ({ ...c }));
    dirty = true;
  }
  const hasAvenuesManager = db.users.some(
    (u) => u.email.toLowerCase() === AVENUES_MANAGER_ACCOUNT.email
  );
  const avenuesRemoved = db.auditLogs.some(
    (a) =>
      a.action === "DELETE_USER_ACCOUNT" &&
      a.entityId === AVENUES_MANAGER_ACCOUNT.id
  );
  if (!hasAvenuesManager && !avenuesRemoved) {
    db.users.push({
      ...AVENUES_MANAGER_ACCOUNT,
      lastLoginAt: new Date().toISOString(),
    });
    dirty = true;
  }
  if (!db.enquiriesClearedV1) {
    db.enquiries = [];
    db.followUps = [];
    db.messageLogs = [];
    db.enquiriesClearedV1 = true;
    dirty = true;
  }
  if (!db.admissionsClearedV1) {
    db.students = [];
    db.admissions = [];
    db.feePayments = [];
    db.courseProgress = [];
    db.classBookings = [];
    db.documents = [];
    db.incomeExpenses = db.incomeExpenses.filter((entry) => !entry.feePaymentId);
    db.admissionsClearedV1 = true;
    dirty = true;
  }
  if (!db.fullDataClearedV2) {
    db.enquiries = [];
    db.followUps = [];
    db.messageLogs = [];
    db.students = [];
    db.admissions = [];
    db.feePayments = [];
    db.courseProgress = [];
    db.classBookings = [];
    db.documents = [];
    db.staff = [];
    db.attendance = [];
    db.payroll = [];
    db.vehicleLogs = [];
    db.incomeExpenses = [];
    db.vehicles = db.vehicles.map((v) => ({
      ...v,
      assignedTutorId: undefined,
      assignedTutorName: "Unassigned",
    }));
    db.auditLogs = db.auditLogs.filter((a) => a.action === "DELETE_USER_ACCOUNT");
    db.enquiriesClearedV1 = true;
    db.admissionsClearedV1 = true;
    db.fullDataClearedV2 = true;
    dirty = true;
  }
  if (!db.vehiclesClearedV1) {
    db.vehicles = [];
    db.vehicleLogs = [];
    db.vehiclesClearedV1 = true;
    dirty = true;
  }
  if (syncEnquiryFollowUpCycle(db, today)) {
    dirty = true;
  }
  return dirty;
}

async function persistDb(db: CrmDatabase, syncedDate: string): Promise<void> {
  const serialized = JSON.stringify(db);
  if (isRemoteStoreEnabled()) {
    await saveRemoteDb(db);
  }
  try {
    const dir = getDataDir();
    const file = getDbFilePath();
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(file, serialized, "utf8");
    const stat = await fs.stat(file);
    dbCache.db = db;
    dbCache.mtimeMs = stat.mtimeMs;
    dbCache.lastSyncedDate = syncedDate;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException | undefined)?.code;
    if (code === "EROFS" || code === "EACCES" || code === "EPERM") {
      try {
        const tmpDir = switchToTempDataDir();
        const tmpFile = path.join(tmpDir, "preview-db.json");
        await fs.mkdir(tmpDir, { recursive: true });
        await fs.writeFile(tmpFile, serialized, "utf8");
        const stat = await fs.stat(tmpFile);
        dbCache.db = db;
        dbCache.mtimeMs = stat.mtimeMs;
        dbCache.lastSyncedDate = syncedDate;
        return;
      } catch {
        // Fall through to in-memory cache so SSR never crashes
      }
    }
    dbCache.db = db;
    dbCache.lastSyncedDate = syncedDate;
  }
}

export async function readDb(_options?: { bypassRemoteCache?: boolean }): Promise<CrmDatabase> {
  void _options;
  const today = todayIsoDate();

  if (isRemoteStoreEnabled()) {
    const remoteDb = await loadRemoteDb();
    if (remoteDb) {
      const dirty = normalizeLoadedDb(remoteDb, today);
      if (dirty) {
        await persistDb(remoteDb, today);
      } else {
        dbCache.db = remoteDb;
        dbCache.lastSyncedDate = today;
      }
      return remoteDb;
    }
  }

  try {
    const file = getDbFilePath();
    const stat = await fs.stat(file);
    if (dbCache.db && dbCache.mtimeMs === stat.mtimeMs) {
      if (dbCache.lastSyncedDate !== today) {
        const changed = syncEnquiryFollowUpCycle(dbCache.db, today);
        if (changed) {
          await persistDb(dbCache.db, today);
        } else {
          dbCache.lastSyncedDate = today;
        }
      }
      return dbCache.db;
    }

    const raw = await fs.readFile(file, "utf8");
    const db = JSON.parse(raw) as CrmDatabase;
    const dirty = normalizeLoadedDb(db, today);
    if (dirty) {
      await persistDb(db, today);
    } else {
      dbCache.db = db;
      dbCache.mtimeMs = stat.mtimeMs;
      dbCache.lastSyncedDate = today;
    }
    return db;
  } catch {
    if (dbCache.db) {
      return dbCache.db;
    }
    const seed = createSeedDatabase();
    syncEnquiryFollowUpCycle(seed, today);
    await persistDb(seed, today);
    return seed;
  }
}

async function mutateDb<T>(fn: (db: CrmDatabase) => T | Promise<T>): Promise<T> {
  const run = async () => {
    const db = await readDb({ bypassRemoteCache: true });
    const result = await fn(db);
    await persistDb(db, dbCache.lastSyncedDate || todayIsoDate());
    return result;
  };
  const next = writeQueue.then(run, run);
  writeQueue = next.catch(() => { });
  globalForDb.__solamalaiWriteQueue = writeQueue;
  return next;
}

export function addAudit(
  db: CrmDatabase,
  actorName: string,
  actorRole: UserRole | "system" | "public",
  action: string,
  entityType: string,
  entityId: string,
  details: string
): AuditLogEntry {
  const entry: AuditLogEntry = {
    id: uid("aud"),
    actorName,
    actorRole,
    action,
    entityType,
    entityId,
    details,
    createdAt: new Date().toISOString(),
  };
  db.auditLogs.unshift(entry);
  db.auditLogs = db.auditLogs.slice(0, 80);
  return entry;
}

export async function logAuthEvent(
  actorName: string,
  actorRole: UserRole,
  action: "LOGIN" | "LOGOUT" | "PASSWORD_RESET_REQUEST",
  details: string
) {
  return mutateDb((db) => {
    const user = db.users.find((u) => u.fullName === actorName);
    if (user && action === "LOGIN") {
      user.lastLoginAt = new Date().toISOString();
    }
    return addAudit(db, actorName, actorRole, action, "auth", user?.id ?? "", details);
  });
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPasswordHash(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(keyHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function sanitizeUserAccount(user: UserAccount): UserAccount {
  const { passwordHash, ...safe } = user;
  return {
    ...safe,
    hasPassword: Boolean(passwordHash),
  };
}

export function sanitizeUserAccounts(users: UserAccount[]): UserAccount[] {
  return users.map(sanitizeUserAccount);
}

export async function authenticatePreviewUser(
  email: string,
  password?: string
): Promise<UserAccount | null> {
  const db = await readDb({ bypassRemoteCache: true });
  const normalized = email.trim().toLowerCase();
  const found = db.users.find(
    (u) => u.email.toLowerCase() === normalized && u.status === "active"
  );
  if (!found) return null;
  if (found.passwordHash) {
    if (!password || !verifyPasswordHash(password, found.passwordHash)) {
      return null;
    }
  }
  return sanitizeUserAccount(found);
}

/**
 * Strict password-verified lookup safe for production deployments where
 * Supabase Auth is enabled, but specific CRM accounts (e.g. manager login)
 * are authenticated via salted scrypt passwordHash.
 */
export async function authenticatePasswordVerifiedUser(
  email: string,
  password: string
): Promise<UserAccount | null> {
  if (!password) return null;
  const db = await readDb({ bypassRemoteCache: true });
  const normalized = email.trim().toLowerCase();
  const found = db.users.find(
    (u) =>
      u.email.toLowerCase() === normalized &&
      u.status === "active" &&
      Boolean(u.passwordHash)
  );
  if (!found || !found.passwordHash) return null;
  if (!verifyPasswordHash(password, found.passwordHash)) return null;
  return sanitizeUserAccount(found);
}

export async function createEnquiryRecord(input: {
  prospectName: string;
  mobile: string;
  email?: string;
  address?: string;
  inquiryFor?: string;
  inquiryType?: "Hot" | "Cold" | "Warm";
  enquiryDate?: string;
  courseInterest: string;
  source?: string;
  notes?: string;
  followUpDate?: string;
  followUpTime?: string;
  actorName?: string;
  actorRole?: UserRole | "public";
}): Promise<{
  enquiry: Enquiry;
  followUps: FollowUp[];
  duplicateWarning: boolean;
  existingEnquiry?: Enquiry;
}> {
  const mobile = normalizeMobile(input.mobile);
  return mutateDb((db) => {
    const existing = db.enquiries.find((e) => normalizeMobile(e.mobile) === mobile);
    const today = todayIsoDate();
    const enquiryDate = input.enquiryDate || today;
    const firstFollowUpDate = addDaysIsoDate(enquiryDate, 3);
    const enquiry: Enquiry = {
      id: uid("enq"),
      prospectName: input.prospectName.trim(),
      mobile,
      email: input.email?.trim() || undefined,
      address: input.address?.trim() || undefined,
      inquiryFor: input.inquiryFor?.trim() || undefined,
      inquiryType: input.inquiryType,
      followUpDate: firstFollowUpDate,
      enquiryDate,
      courseInterest: input.courseInterest.trim() || "Basic",
      source: input.source?.trim() || "Walk-in",
      notes: input.notes?.trim() || "",
      status: firstFollowUpDate <= today ? "Follow-up Due" : "New",
      assignedTo: input.actorName || "Meenakshi Sundaram",
      createdAt: new Date().toISOString(),
    };
    db.enquiries.unshift(enquiry);

    const createdFollowUps: FollowUp[] = [];
    for (const def of FOLLOW_UP_STAGES) {
      const dueDate = addDaysIsoDate(enquiryDate, def.offsetDays);
      const stageFu: FollowUp = {
        id: `fu-${enquiry.id}-s${def.stage}`,
        enquiryId: enquiry.id,
        prospectName: enquiry.prospectName,
        mobile: enquiry.mobile,
        courseInterest: enquiry.courseInterest,
        dueDate,
        dueTime: input.followUpTime || "10:00",
        assignedUser: enquiry.assignedTo,
        templateName: `${def.label} (Day ${def.offsetDays})`,
        notes: `${def.label} scheduled (${def.offsetDays} days after enquiry)`,
        followUpStage: def.stage,
        status: computeFollowUpStatus(dueDate, today),
      };
      db.followUps.push(stageFu);
      createdFollowUps.push(stageFu);
    }

    addAudit(
      db,
      input.actorName || "Public Visitor",
      input.actorRole || "public",
      "CREATE_ENQUIRY",
      "enquiry",
      enquiry.id,
      `Created enquiry for ${enquiry.prospectName} (${enquiry.mobile}) with 4 automated follow-ups`
    );

    return {
      enquiry,
      followUps: createdFollowUps,
      duplicateWarning: Boolean(existing),
      existingEnquiry: existing,
    };
  });
}

export async function updateEnquiryRecord(input: {
  id: string;
  status?: EnquiryStatus;
  notes?: string;
  courseInterest?: string;
  actorName: string;
  actorRole: UserRole;
}): Promise<{ enquiry: Enquiry; followUps: FollowUp[] } | null> {
  return mutateDb((db) => {
    const enq = db.enquiries.find((e) => e.id === input.id);
    if (!enq) return null;
    if (input.status) enq.status = input.status;
    if (input.notes !== undefined) enq.notes = input.notes;
    if (input.courseInterest) enq.courseInterest = input.courseInterest;

    if (
      enq.status === "Converted" ||
      enq.status === "Not Interested" ||
      enq.status === "Unconverted"
    ) {
      stopPendingFollowUps(db, enq.id);
    }

    addAudit(
      db,
      input.actorName,
      input.actorRole,
      "UPDATE_ENQUIRY",
      "enquiry",
      enq.id,
      `Updated enquiry ${enq.prospectName} -> ${enq.status}`
    );
    return {
      enquiry: enq,
      followUps: db.followUps.filter((f) => f.enquiryId === enq.id),
    };
  });
}

export async function createFollowUpRecord(input: {
  enquiryId: string;
  dueDate: string;
  dueTime: string;
  templateName: string;
  notes: string;
  actorName: string;
  actorRole: UserRole;
}): Promise<FollowUp | null> {
  return mutateDb((db) => {
    const enq = db.enquiries.find((e) => e.id === input.enquiryId);
    if (!enq) return null;
    const today = todayIsoDate();
    const status =
      input.dueDate < today
        ? "Overdue"
        : input.dueDate === today
          ? "Due Today"
          : "Upcoming";

    const fu: FollowUp = {
      id: uid("fu"),
      enquiryId: enq.id,
      prospectName: enq.prospectName,
      mobile: enq.mobile,
      courseInterest: enq.courseInterest,
      dueDate: input.dueDate,
      dueTime: input.dueTime || "10:00",
      assignedUser: input.actorName,
      templateName: input.templateName || "Enquiry Follow-up",
      notes: input.notes,
      status,
    };
    db.followUps.unshift(fu);
    enq.status = "Follow-up Due";
    addAudit(
      db,
      input.actorName,
      input.actorRole,
      "SCHEDULE_FOLLOWUP",
      "follow_up",
      fu.id,
      `Scheduled follow-up for ${enq.prospectName} on ${input.dueDate}`
    );
    return fu;
  });
}

export async function completeFollowUpRecord(input: {
  followUpId: string;
  enquiryId?: string;
  followUpStage?: number;
  nextDueDate?: string;
  nextDueTime?: string;
  notes?: string;
  responseNotes?: string;
  outcomeStatus?: EnquiryStatus;
  actorName: string;
  actorRole: UserRole;
}): Promise<{
  completed: FollowUp | null;
  nextFollowUp?: FollowUp;
  enquiry?: Enquiry;
  enquiryFollowUps?: FollowUp[];
}> {
  return mutateDb((db) => {
    let fu = db.followUps.find((f) => f.id === input.followUpId);
    if (!fu && input.enquiryId && input.followUpStage !== undefined) {
      fu = db.followUps.find(
        (f) =>
          f.enquiryId === input.enquiryId &&
          f.followUpStage === input.followUpStage
      );
    }
    if (!fu) return { completed: null };
    const response = (input.responseNotes ?? input.notes ?? "").trim();
    fu.status = "Completed";
    fu.completedAt = new Date().toISOString();
    if (response) {
      fu.responseNotes = response;
      fu.notes = response;
    }

    const enq = db.enquiries.find((e) => e.id === fu.enquiryId);
    if (enq) {
      if (input.outcomeStatus === "Not Interested") {
        enq.status = "Not Interested";
        stopPendingFollowUps(db, enq.id);
      } else if (input.outcomeStatus === "Converted") {
        enq.status = "Converted";
        stopPendingFollowUps(db, enq.id);
      } else {
        const stages = db.followUps.filter(
          (f) => f.enquiryId === enq.id && f.followUpStage !== undefined
        );
        if (stages.length === 4 && stages.every((s) => s.status === "Completed")) {
          enq.status = "Unconverted";
          stopPendingFollowUps(db, enq.id);
          addAudit(
            db,
            input.actorName,
            input.actorRole,
            "UNCONVERTED_ENQUIRY",
            "enquiry",
            enq.id,
            `Moved ${enq.prospectName} to Unconverted after all 4 follow-up attempts`
          );
        } else {
          enq.status = input.outcomeStatus || "Contacted";
        }
      }
      if (response) {
        enq.notes = enq.notes ? `${enq.notes} | F${fu.followUpStage || ""}: ${response}` : response;
      }
    }

    let nextFollowUp: FollowUp | undefined;
    if (input.nextDueDate && enq && enq.status !== "Converted" && enq.status !== "Not Interested" && enq.status !== "Unconverted") {
      const today = todayIsoDate();
      nextFollowUp = {
        id: uid("fu"),
        enquiryId: fu.enquiryId,
        studentId: fu.studentId,
        prospectName: fu.prospectName,
        mobile: fu.mobile,
        courseInterest: fu.courseInterest,
        dueDate: input.nextDueDate,
        dueTime: input.nextDueTime || "10:30",
        assignedUser: input.actorName,
        templateName: fu.templateName,
        notes: response || "Next scheduled follow-up",
        status: computeFollowUpStatus(input.nextDueDate, today),
      };
      db.followUps.unshift(nextFollowUp);
    }

    syncEnquiryFollowUpCycle(db, todayIsoDate());

    addAudit(
      db,
      input.actorName,
      input.actorRole,
      "COMPLETE_FOLLOWUP",
      "follow_up",
      fu.id,
      `Completed follow-up for ${fu.prospectName}${response ? `: ${response}` : ""}`
    );

    return {
      completed: fu,
      nextFollowUp,
      enquiry: enq,
      enquiryFollowUps: db.followUps.filter((f) => f.enquiryId === fu.enquiryId),
    };
  });
}

export async function dispatchReminderMessage(input: {
  enquiryId?: string;
  followUpId?: string;
  recipient: string;
  recipientName: string;
  courseInterest: string;
  channel: "whatsapp" | "sms" | "email";
  templateName: string;
  customBody?: string;
  actorName: string;
  actorRole: UserRole;
}): Promise<MessageLog> {
  return mutateDb((db) => {
    const tpl = db.reminderTemplates.find((t) => t.name === input.templateName);
    const rawBody =
      input.customBody ||
      tpl?.body ||
      `Hello {{name}}, reminder from Solamalai Driving School regarding {{course}}.`;
    const body = rawBody
      .replace(/\{\{name\}\}/g, input.recipientName)
      .replace(/\{\{course\}\}/g, input.courseInterest)
      .replace(/\{\{register_number\}\}/g, input.recipient);

    const providerConfigured = Boolean(
      process.env.REMINDER_PROVIDER &&
      process.env.REMINDER_PROVIDER !== "none" &&
      process.env.WHATSAPP_API_TOKEN
    );

    // PRD FR-04: Never display as delivered unless provider confirms delivery
    const log: MessageLog = {
      id: uid("msg"),
      followUpId: input.followUpId,
      enquiryId: input.enquiryId,
      channel: input.channel,
      recipient: normalizeMobile(input.recipient),
      templateName: input.templateName,
      messageBody: body,
      scheduledAt: new Date().toISOString(),
      providerStatus: providerConfigured ? "sent" : "provider_unconfigured",
      providerResponse: providerConfigured
        ? "Accepted by configured messaging provider (awaiting delivery webhook)"
        : "Messaging provider not connected yet — queued in local log. Configure WHATSAPP_API_TOKEN in .env.local to send live.",
      createdAt: new Date().toISOString(),
    };
    db.messageLogs.unshift(log);

    addAudit(
      db,
      input.actorName,
      input.actorRole,
      "DISPATCH_REMINDER",
      "message_log",
      log.id,
      `Reminder (${input.channel}) for ${input.recipientName}: status=${log.providerStatus}`
    );

    return log;
  });
}

export async function createStudentAdmission(input: {
  fullName: string;
  mobile: string;
  address?: string;
  email?: string;
  courseId: string;
  discount?: number;
  initialPayment?: number;
  paymentMode?: PaymentMode;
  allowSharedFamilyNumber?: boolean;
  enquiryId?: string;
  notes?: string;
  actorName: string;
  actorRole: UserRole;
}): Promise<
  | {
    ok: true;
    student: Student;
    admission: Admission;
    payment?: FeePayment;
  }
  | { ok: false; code: "DUPLICATE_MOBILE"; existingStudent: Student }
> {
  const mobile = normalizeMobile(input.mobile);
  return mutateDb((db) => {
    const existing = db.students.find((s) => normalizeMobile(s.mobile) === mobile);
    if (existing && !input.allowSharedFamilyNumber) {
      return { ok: false, code: "DUPLICATE_MOBILE", existingStudent: existing };
    }

    const course =
      db.courses.find((c) => c.id === input.courseId || c.name === input.courseId) ||
      db.courses[0];

    const registerNumber = existing
      ? `${mobile}-${db.students.filter((s) => s.mobile === mobile).length + 1}`
      : mobile;

    const today = todayIsoDate();
    const student: Student = {
      id: uid("stu"),
      registerNumber,
      fullName: input.fullName.trim(),
      mobile,
      email: input.email?.trim() || undefined,
      sharedFamilyNumber: Boolean(existing),
      address: input.address?.trim() || "Madurai",
      admissionDate: today,
      status: "Active",
      enquiryId: input.enquiryId,
      notes: input.notes?.trim() || "",
    };
    db.students.unshift(student);

    const discount = Math.max(0, Number(input.discount || 0));
    const totalPayable = Math.max(course.feeAmount - discount, 0);
    const initialPaid = Math.min(Math.max(0, Number(input.initialPayment || 0)), totalPayable);

    const admission: Admission = {
      id: uid("adm"),
      studentId: student.id,
      courseId: course.id,
      courseName: course.name,
      admissionDate: today,
      courseFee: course.feeAmount,
      discount,
      totalPayable,
      amountPaid: initialPaid,
      balance: Math.max(totalPayable - initialPaid, 0),
      status: "Active",
      enquiryId: input.enquiryId,
      notes: input.notes?.trim() || "",
    };
    db.admissions.unshift(admission);

    const progress: CourseProgress = {
      studentId: student.id,
      studentName: student.fullName,
      registerNumber: student.registerNumber,
      courseName: course.name,
      theoryRequired: course.theorySessions,
      theoryCompleted: 0,
      simulatorRequired: course.simulatorSessions,
      simulatorCompleted: 0,
      onroadRequired: course.onroadSessions,
      onroadCompleted: 0,
      llrStatus: "Not Applied",
      llrNumber: "",
      dlStatus: "Not Eligible",
      dlNumber: "",
    };
    db.courseProgress.unshift(progress);

    let payment: FeePayment | undefined;
    if (initialPaid > 0) {
      const receiptNo = `REC-2026-${1185 + db.feePayments.length}`;
      payment = {
        id: uid("payrec"),
        studentId: student.id,
        admissionId: admission.id,
        studentName: student.fullName,
        registerNumber: student.registerNumber,
        amount: initialPaid,
        paymentDate: today,
        paymentMode: input.paymentMode || "UPI / GPay",
        receiptNumber: receiptNo,
        referenceNumber: receiptNo,
        remarks: "Admission fee payment",
        recordedBy: input.actorName,
      };
      db.feePayments.unshift(payment);

      db.incomeExpenses.unshift({
        id: uid("fin"),
        transactionType: "income",
        category: "Student Fees",
        amount: initialPaid,
        transactionDate: today,
        paymentMode: payment.paymentMode,
        referenceNumber: receiptNo,
        description: `Fee · ${student.fullName}`,
        feePaymentId: payment.id,
        createdBy: input.actorName,
      });
    }

    const matchedEnquiries = db.enquiries.filter(
      (e) =>
        (input.enquiryId && e.id === input.enquiryId) ||
        (e.status !== "Converted" && normalizeMobile(e.mobile) === mobile)
    );
    for (const enq of matchedEnquiries) {
      enq.status = "Converted";
      stopPendingFollowUps(db, enq.id, student.id);
    }

    addAudit(
      db,
      input.actorName,
      input.actorRole,
      input.enquiryId ? "CONVERT_ENQUIRY_TO_ADMISSION" : "CREATE_ADMISSION",
      "admission",
      admission.id,
      `Admitted ${student.fullName} (Reg: ${student.registerNumber}) for ${course.name}`
    );

    return { ok: true, student, admission, payment };
  });
}

function resolveImportCourse(
  courses: CoursePackage[],
  hint: string
): CoursePackage {
  const clean = hint.trim().toLowerCase();
  if (clean) {
    const exact = courses.find(
      (c) =>
        c.id.toLowerCase() === clean ||
        c.code.toLowerCase() === clean ||
        c.name.toLowerCase() === clean
    );
    if (exact) return exact;
    const partial = courses.find(
      (c) =>
        c.name.toLowerCase().includes(clean) ||
        clean.includes(c.name.toLowerCase())
    );
    if (partial) return partial;
  }
  return courses[0];
}

export async function importStudentsBatch(input: {
  rows: ParsedStudentImportRow[];
  allowSharedFamilyNumber?: boolean;
  actorName: string;
  actorRole: UserRole;
}): Promise<{
  importedCount: number;
  skipped: StudentImportRowError[];
  admissions: Admission[];
  payments: FeePayment[];
  importedStudents: Array<{
    row: number;
    studentName: string;
    registerNumber: string;
    courseName: string;
  }>;
}> {
  return mutateDb((db) => {
    const mobileCounts = new Map<string, number>();
    for (const s of db.students) {
      const mob = normalizeMobile(s.mobile);
      mobileCounts.set(mob, (mobileCounts.get(mob) ?? 0) + 1);
    }

    const skipped: StudentImportRowError[] = [];
    const newStudents: Student[] = [];
    const newAdmissions: Admission[] = [];
    const newProgress: CourseProgress[] = [];
    const newPayments: FeePayment[] = [];
    const newFinanceEntries: IncomeExpenseEntry[] = [];
    const importedStudents: Array<{
      row: number;
      studentName: string;
      registerNumber: string;
      courseName: string;
    }> = [];

    let paymentSeq = db.feePayments.length;

    for (const row of input.rows) {
      const existingCount = mobileCounts.get(row.mobile) ?? 0;
      if (existingCount > 0 && !input.allowSharedFamilyNumber) {
        skipped.push({
          row: row.rowNumber,
          name: row.fullName,
          mobile: row.mobile,
          reason: "Mobile number already exists (skipped duplicate).",
        });
        continue;
      }

      const nextCount = existingCount + 1;
      mobileCounts.set(row.mobile, nextCount);
      const sharedFamilyNumber = existingCount > 0;
      const registerNumber = sharedFamilyNumber
        ? `${row.mobile}-${nextCount}`
        : row.mobile;

      const course = resolveImportCourse(db.courses, row.courseHint);
      const courseFee =
        row.courseFee !== undefined ? Math.round(row.courseFee) : course.feeAmount;
      const discount = Math.min(Math.max(0, Math.round(row.discount)), courseFee);
      const totalPayable = Math.max(courseFee - discount, 0);
      const amountPaid = Math.min(Math.max(0, Math.round(row.amountPaid)), totalPayable);
      const balance = Math.max(totalPayable - amountPaid, 0);

      const student: Student = {
        id: uid("stu"),
        registerNumber,
        fullName: row.fullName,
        mobile: row.mobile,
        email: row.email || undefined,
        sharedFamilyNumber,
        address: row.address || "Madurai",
        admissionDate: row.admissionDate,
        status: row.status,
        notes: row.notes,
      };

      const admissionStatus: Admission["status"] =
        row.status === "Completed"
          ? "Completed"
          : row.status === "Inactive"
            ? "Cancelled"
            : "Active";

      const admission: Admission = {
        id: uid("adm"),
        studentId: student.id,
        courseId: course.id,
        courseName: course.name,
        admissionDate: row.admissionDate,
        courseFee,
        discount,
        totalPayable,
        amountPaid,
        balance,
        status: admissionStatus,
        notes: row.notes,
      };

      const progress: CourseProgress = {
        studentId: student.id,
        studentName: student.fullName,
        registerNumber: student.registerNumber,
        courseName: course.name,
        theoryRequired: course.theorySessions,
        theoryCompleted: Math.min(row.theoryCompleted, course.theorySessions),
        simulatorRequired: course.simulatorSessions,
        simulatorCompleted: Math.min(row.simulatorCompleted, course.simulatorSessions),
        onroadRequired: course.onroadSessions,
        onroadCompleted: Math.min(row.onroadCompleted, course.onroadSessions),
        llrStatus: row.llrStatus,
        llrNumber: row.llrNumber,
        llrExpiryDate: row.llrExpiryDate,
        dlStatus: row.dlStatus,
        dlScheduledDate: row.dlScheduledDate,
        dlNumber: row.dlNumber,
      };

      newStudents.push(student);
      newAdmissions.push(admission);
      newProgress.push(progress);
      importedStudents.push({
        row: row.rowNumber,
        studentName: student.fullName,
        registerNumber: student.registerNumber,
        courseName: course.name,
      });

      if (amountPaid > 0) {
        paymentSeq += 1;
        const year = row.admissionDate.slice(0, 4) || "2026";
        const receiptNo = `REC-${year}-${1185 + paymentSeq}`;
        const payment: FeePayment = {
          id: uid("payrec"),
          studentId: student.id,
          admissionId: admission.id,
          studentName: student.fullName,
          registerNumber: student.registerNumber,
          amount: amountPaid,
          paymentDate: row.admissionDate,
          paymentMode: row.paymentMode,
          receiptNumber: receiptNo,
          referenceNumber: receiptNo,
          remarks: "Imported existing student fee payment",
          recordedBy: input.actorName,
        };
        newPayments.push(payment);

        newFinanceEntries.push({
          id: uid("fin"),
          transactionType: "income",
          category: "Student Fees",
          amount: amountPaid,
          transactionDate: row.admissionDate,
          paymentMode: payment.paymentMode,
          referenceNumber: receiptNo,
          description: `Fee · ${student.fullName}`,
          feePaymentId: payment.id,
          createdBy: input.actorName,
        });
      }

      const matchedEnquiries = db.enquiries.filter(
        (e) => e.status !== "Converted" && normalizeMobile(e.mobile) === row.mobile
      );
      for (const enq of matchedEnquiries) {
        enq.status = "Converted";
        stopPendingFollowUps(db, enq.id, student.id);
      }
    }

    if (newStudents.length > 0) {
      db.students = [...newStudents, ...db.students];
      db.admissions = [...newAdmissions, ...db.admissions];
      db.courseProgress = [...newProgress, ...db.courseProgress];
      if (newPayments.length > 0) {
        db.feePayments = [...newPayments, ...db.feePayments];
        db.incomeExpenses = [...newFinanceEntries, ...db.incomeExpenses];
      }

      addAudit(
        db,
        input.actorName,
        input.actorRole,
        "IMPORT_STUDENTS_EXCEL",
        "student",
        "batch",
        `Imported ${newStudents.length} existing student(s) from Excel (${skipped.length} duplicate(s) skipped)`
      );
    }

    return {
      importedCount: newStudents.length,
      skipped,
      admissions: newAdmissions,
      payments: newPayments,
      importedStudents,
    };
  });
}

export async function updateStudentDetailsRecord(input: {
  studentId: string;
  fullName: string;
  mobile: string;
  address?: string;
  email?: string;
  status?: "Active" | "Completed" | "Inactive";
  photo?: UploadedMediaInput;
  removePhoto?: boolean;
  actorName: string;
  actorRole: UserRole;
}): Promise<{ ok: true; student: Student } | { ok: false; error: string }> {
  const mobile = normalizeMobile(input.mobile);
  const savedPhoto = await saveUploadedMedia("students", input.photo);
  return mutateDb((db) => {
    const stu = db.students.find((s) => s.id === input.studentId);
    if (!stu) {
      return { ok: false, error: "Student not found." };
    }

    const oldName = stu.fullName;
    const oldReg = stu.registerNumber;
    const conflict = db.students.find(
      (s) => s.id !== stu.id && normalizeMobile(s.mobile) === mobile && !stu.sharedFamilyNumber
    );
    if (conflict) {
      return {
        ok: false,
        error: `Mobile ${mobile} is already assigned to ${conflict.fullName}.`,
      };
    }

    stu.fullName = input.fullName.trim();
    stu.mobile = mobile;
    stu.address = input.address?.trim() || stu.address;
    stu.email = input.email?.trim() || undefined;
    if (input.status) stu.status = input.status;
    if (savedPhoto) {
      stu.photoUrl = savedPhoto.url;
    } else if (input.removePhoto) {
      stu.photoUrl = undefined;
    }
    if (!stu.sharedFamilyNumber) {
      stu.registerNumber = mobile;
    }

    if (stu.fullName !== oldName || stu.registerNumber !== oldReg) {
      db.courseProgress.forEach((p) => {
        if (p.studentId === stu.id) {
          p.studentName = stu.fullName;
          p.registerNumber = stu.registerNumber;
        }
      });
      db.classBookings.forEach((b) => {
        if (b.studentId === stu.id) {
          b.studentName = stu.fullName;
          b.registerNumber = stu.registerNumber;
        }
      });
      db.feePayments.forEach((p) => {
        if (p.studentId === stu.id) {
          p.studentName = stu.fullName;
          p.registerNumber = stu.registerNumber;
        }
      });
    }

    addAudit(
      db,
      input.actorName,
      input.actorRole,
      "UPDATE_STUDENT_DETAILS",
      "student",
      stu.id,
      `Updated student ${stu.fullName} (${stu.registerNumber})`
    );

    return { ok: true, student: stu };
  });
}

export async function deleteStudentDetailsRecord(input: {
  studentId: string;
  actorName: string;
  actorRole: UserRole;
}): Promise<{ ok: true; studentId: string; fullName: string } | { ok: false; error: string }> {
  return mutateDb((db) => {
    const stu = db.students.find((s) => s.id === input.studentId);
    if (!stu) {
      return { ok: false, error: "Student not found." };
    }

    const removedPaymentIds = new Set(
      db.feePayments.filter((p) => p.studentId === stu.id).map((p) => p.id)
    );

    db.students = db.students.filter((s) => s.id !== stu.id);
    db.admissions = db.admissions.filter((a) => a.studentId !== stu.id);
    db.feePayments = db.feePayments.filter((p) => p.studentId !== stu.id);
    db.incomeExpenses = db.incomeExpenses.filter(
      (entry) => !(entry.feePaymentId && removedPaymentIds.has(entry.feePaymentId))
    );
    db.courseProgress = db.courseProgress.filter((p) => p.studentId !== stu.id);
    db.classBookings = db.classBookings.filter((b) => b.studentId !== stu.id);
    db.documents = db.documents.filter((d) => d.studentId !== stu.id);
    db.followUps.forEach((f) => {
      if (f.studentId === stu.id) {
        f.studentId = undefined;
      }
    });

    addAudit(
      db,
      input.actorName,
      input.actorRole,
      "DELETE_STUDENT",
      "student",
      stu.id,
      `Deleted student ${stu.fullName} (${stu.registerNumber}) and linked admission/fee/class records`
    );

    return { ok: true, studentId: stu.id, fullName: stu.fullName };
  });
}

export async function recordStudentFeePayment(input: {
  studentId: string;
  amount: number;
  paymentMode: PaymentMode;
  referenceNumber?: string;
  remarks?: string;
  actorName: string;
  actorRole: UserRole;
}): Promise<{ payment: FeePayment; admission: Admission } | null> {
  return mutateDb((db) => {
    const student = db.students.find((s) => s.id === input.studentId);
    const admission = db.admissions.find((a) => a.studentId === input.studentId);
    if (!student || !admission) return null;

    const amount = Math.max(0, Number(input.amount));
    if (amount <= 0) return null;

    const receiptNumber = `REC-2026-${1185 + db.feePayments.length}`;
    const today = todayIsoDate();

    const payment: FeePayment = {
      id: uid("payrec"),
      studentId: student.id,
      admissionId: admission.id,
      studentName: student.fullName,
      registerNumber: student.registerNumber,
      amount,
      paymentDate: today,
      paymentMode: input.paymentMode,
      receiptNumber,
      referenceNumber: input.referenceNumber?.trim() || receiptNumber,
      remarks: input.remarks?.trim() || "Instalment payment",
      recordedBy: input.actorName,
    };

    db.feePayments.unshift(payment);
    admission.amountPaid += amount;
    admission.balance = Math.max(admission.totalPayable - admission.amountPaid, 0);

    db.incomeExpenses.unshift({
      id: uid("fin"),
      transactionType: "income",
      category: "Student Fees",
      amount,
      transactionDate: today,
      paymentMode: input.paymentMode,
      referenceNumber: receiptNumber,
      description: `Fee · ${student.fullName}`,
      feePaymentId: payment.id,
      createdBy: input.actorName,
    });

    addAudit(
      db,
      input.actorName,
      input.actorRole,
      "RECORD_PAYMENT",
      "fee_payment",
      payment.id,
      `Recorded ₹${amount} (${input.paymentMode}) for ${student.fullName} · ${receiptNumber}`
    );

    return { payment, admission };
  });
}

function validateClassSlotConflicts(
  db: CrmDatabase,
  input: {
    students: Student[];
    tutor: StaffMember;
    classType: ClassType;
    bookingDate: string;
    timeSlot: string;
    vehicleId?: string;
    excludeBookingId?: string;
  }
): { ok: true; vehicle?: Vehicle } | { ok: false; error: string } {
  const isActiveBooking = (b: ClassBooking) =>
    b.id !== input.excludeBookingId &&
    (b.status === "Scheduled" || b.status === "Rescheduled");

  for (const student of input.students) {
    const studentConflict = db.classBookings.find(
      (b) =>
        isActiveBooking(b) &&
        b.bookingDate === input.bookingDate &&
        b.studentId === student.id &&
        doTimeSlotsOverlap(b.timeSlot, input.timeSlot)
    );
    if (studentConflict) {
      return {
        ok: false,
        error: `Student conflict: ${student.fullName} is already scheduled on ${input.bookingDate} (${studentConflict.timeSlot}) for ${studentConflict.classType} #${studentConflict.sessionNumber}.`,
      };
    }
  }

  const tutorConflict = db.classBookings.find(
    (b) =>
      isActiveBooking(b) &&
      b.bookingDate === input.bookingDate &&
      b.tutorStaffId === input.tutor.id &&
      doTimeSlotsOverlap(b.timeSlot, input.timeSlot) &&
      (input.classType === "theory" ? b.classType !== "theory" : true)
  );
  if (tutorConflict) {
    return {
      ok: false,
      error: `Tutor conflict: ${input.tutor.fullName} is already scheduled on ${input.bookingDate} (${tutorConflict.timeSlot}) with ${tutorConflict.studentName}.`,
    };
  }

  let vehicle: Vehicle | undefined;
  if (input.classType === "onroad" && input.vehicleId) {
    vehicle = db.vehicles.find((v) => v.id === input.vehicleId);
    if (vehicle) {
      if (vehicle.status === "In service") {
        return {
          ok: false,
          error: `Vehicle ${vehicle.registrationNumber} is currently marked In service.`,
        };
      }
      const vehicleConflict = db.classBookings.find(
        (b) =>
          isActiveBooking(b) &&
          b.bookingDate === input.bookingDate &&
          b.vehicleId === vehicle!.id &&
          doTimeSlotsOverlap(b.timeSlot, input.timeSlot)
      );
      if (vehicleConflict) {
        return {
          ok: false,
          error: `Vehicle conflict: ${vehicle.registrationNumber} is already booked on ${input.bookingDate} (${vehicleConflict.timeSlot}).`,
        };
      }
    }
  }

  return { ok: true, vehicle };
}

export async function createClassBookingsBatchRecord(input: {
  studentIds: string[];
  bookingDate: string;
  timeSlot: string;
  classType: ClassType;
  sessionNumber?: number;
  tutorStaffId: string;
  vehicleId?: string;
  locationLabel?: string;
  remarks?: string;
  actorName: string;
  actorRole: UserRole;
}): Promise<
  | { ok: true; bookings: ClassBooking[] }
  | { ok: false; error: string }
> {
  return mutateDb((db) => {
    const uniqueStudentIds = Array.from(new Set(input.studentIds.filter(Boolean)));
    if (uniqueStudentIds.length === 0) {
      return { ok: false, error: "Select at least one student." };
    }
    if (uniqueStudentIds.length > 1 && input.classType !== "theory") {
      return {
        ok: false,
        error: "Multiple students can only be scheduled together for a Theory class.",
      };
    }

    const tutor = db.staff.find((s) => s.id === input.tutorStaffId);
    if (!tutor) {
      return { ok: false, error: "Invalid tutor selection." };
    }

    const students = uniqueStudentIds
      .map((id) => db.students.find((s) => s.id === id))
      .filter((s): s is Student => Boolean(s));
    if (students.length !== uniqueStudentIds.length) {
      return { ok: false, error: "One or more selected students are invalid." };
    }

    if (isClassSlotInPast(input.bookingDate, input.timeSlot)) {
      return {
        ok: false,
        error: `Cannot book a past or elapsed time slot (${formatDateDisplay(input.bookingDate)} · ${input.timeSlot}). Please select an upcoming future slot.`,
      };
    }

    const conflictCheck = validateClassSlotConflicts(db, {
      students,
      tutor,
      classType: input.classType,
      bookingDate: input.bookingDate,
      timeSlot: input.timeSlot,
      vehicleId: input.vehicleId,
    });
    if (!conflictCheck.ok) {
      return conflictCheck;
    }
    const vehicle = conflictCheck.vehicle;

    const createdBookings: ClassBooking[] = [];
    for (const student of students) {
      const progress = db.courseProgress.find((p) => p.studentId === student.id);
      const totalForType =
        input.classType === "theory"
          ? progress?.theoryRequired ?? 3
          : input.classType === "simulator"
            ? progress?.simulatorRequired ?? 6
            : progress?.onroadRequired ?? 10;

      const existingCount = db.classBookings.filter(
        (b) =>
          b.studentId === student.id &&
          b.classType === input.classType &&
          (b.status === "Completed" || b.status === "Scheduled")
      ).length;

      const sessionNumber = input.sessionNumber
        ? Math.min(Math.max(1, input.sessionNumber), totalForType)
        : Math.min(existingCount + 1, totalForType);

      const booking: ClassBooking = {
        id: uid("cls"),
        studentId: student.id,
        studentName: student.fullName,
        registerNumber: student.registerNumber,
        bookingDate: input.bookingDate,
        timeSlot: input.timeSlot,
        classType: input.classType,
        sessionNumber,
        totalSessionsForType: totalForType,
        tutorStaffId: tutor.id,
        tutorName: tutor.fullName,
        vehicleId: vehicle?.id,
        vehicleLabel:
          vehicle?.registrationNumber ||
          input.locationLabel?.trim() ||
          (input.classType === "theory" ? "Classroom A" : "Bay 01 · LMV Sim"),
        status: "Scheduled",
        remarks: input.remarks?.trim() || "",
        history: [
          {
            at: new Date().toISOString(),
            by: input.actorName,
            fromStatus: "New",
            toStatus: "Scheduled",
            note: "Slot booked",
          },
        ],
      };

      db.classBookings.unshift(booking);
      createdBookings.push(booking);
      addAudit(
        db,
        input.actorName,
        input.actorRole,
        "BOOK_CLASS",
        "class_booking",
        booking.id,
        `Booked ${booking.classType} #${booking.sessionNumber} for ${student.fullName} on ${booking.bookingDate} ${booking.timeSlot}`
      );
    }

    return { ok: true, bookings: createdBookings };
  });
}

export async function createClassBookingRecord(input: {
  studentId: string;
  bookingDate: string;
  timeSlot: string;
  classType: ClassType;
  sessionNumber?: number;
  tutorStaffId: string;
  vehicleId?: string;
  locationLabel?: string;
  remarks?: string;
  actorName: string;
  actorRole: UserRole;
}): Promise<
  | { ok: true; booking: ClassBooking }
  | { ok: false; error: string }
> {
  const res = await createClassBookingsBatchRecord({
    ...input,
    studentIds: [input.studentId],
  });
  if (!res.ok) return res;
  return { ok: true, booking: res.bookings[0] };
}

function recalculateProgressForStudent(db: CrmDatabase, studentId: string) {
  const prog = db.courseProgress.find((p) => p.studentId === studentId);
  if (!prog) return;
  const completed = db.classBookings.filter(
    (b) => b.studentId === studentId && b.status === "Completed"
  );
  prog.theoryCompleted = Math.min(
    prog.theoryRequired,
    completed.filter((b) => b.classType === "theory").length
  );
  prog.simulatorCompleted = Math.min(
    prog.simulatorRequired,
    completed.filter((b) => b.classType === "simulator").length
  );
  prog.onroadCompleted = Math.min(
    prog.onroadRequired,
    completed.filter((b) => b.classType === "onroad").length
  );
}

export async function updateClassBookingStatusRecord(input: {
  bookingId: string;
  status: BookingStatus;
  bookingDate?: string;
  timeSlot?: string;
  tutorStaffId?: string;
  vehicleId?: string;
  locationLabel?: string;
  remarks?: string;
  actorName: string;
  actorRole: UserRole;
}): Promise<
  | { ok: true; booking?: ClassBooking; deletedBookingId?: string; progress?: CourseProgress }
  | { ok: false; statusCode: number; error: string }
> {
  return mutateDb((db) => {
    const booking = db.classBookings.find((b) => b.id === input.bookingId);
    if (!booking) {
      return { ok: false, statusCode: 404, error: "Booking not found." };
    }

    const prevStatus = booking.status;
    if (input.status === "Rescheduled") {
      const nextDate = input.bookingDate || booking.bookingDate;
      const nextSlot = input.timeSlot || booking.timeSlot;
      const nextTutorId = input.tutorStaffId || booking.tutorStaffId;
      const nextVehicleId =
        booking.classType === "onroad"
          ? input.vehicleId ?? booking.vehicleId
          : undefined;

      const tutor = db.staff.find((s) => s.id === nextTutorId);
      if (!tutor) {
        return { ok: false, statusCode: 400, error: "Invalid tutor selection." };
      }
      const student = db.students.find((s) => s.id === booking.studentId);
      if (!student) {
        return { ok: false, statusCode: 404, error: "Student not found." };
      }

      if (isClassSlotInPast(nextDate, nextSlot)) {
        return {
          ok: false,
          statusCode: 400,
          error: `Cannot reschedule to a past or elapsed time slot (${formatDateDisplay(nextDate)} · ${nextSlot}). Please select an upcoming future slot.`,
        };
      }

      const conflictCheck = validateClassSlotConflicts(db, {
        students: [student],
        tutor,
        classType: booking.classType,
        bookingDate: nextDate,
        timeSlot: nextSlot,
        vehicleId: nextVehicleId,
        excludeBookingId: booking.id,
      });
      if (!conflictCheck.ok) {
        return { ok: false, statusCode: 409, error: conflictCheck.error };
      }

      const prevDate = booking.bookingDate;
      const prevTimeSlot = booking.timeSlot;
      const prevTutorName = booking.tutorName;
      const prevVehicleLabel = booking.vehicleLabel;
      const classLabel = `${booking.classType} Class ${String(booking.sessionNumber).padStart(2, "0")}/${String(booking.totalSessionsForType).padStart(2, "0")}`;
      const reasonText = (input.remarks || "").trim();

      booking.bookingDate = nextDate;
      booking.timeSlot = nextSlot;
      booking.tutorStaffId = tutor.id;
      booking.tutorName = tutor.fullName;
      if (booking.classType === "onroad") {
        booking.vehicleId = conflictCheck.vehicle?.id;
        booking.vehicleLabel = conflictCheck.vehicle?.registrationNumber || "Vehicle";
      } else if (input.locationLabel !== undefined && input.locationLabel.trim()) {
        booking.vehicleLabel = input.locationLabel.trim();
      }
      booking.status = "Rescheduled";
      if (reasonText) booking.remarks = reasonText;
      booking.history.push({
        at: new Date().toISOString(),
        by: input.actorName,
        fromStatus: prevStatus,
        toStatus: "Rescheduled",
        note: `Previous: ${formatDateDisplay(prevDate)} · ${prevTimeSlot} · ${classLabel} (${prevTutorName} / ${prevVehicleLabel}) → New: ${formatDateDisplay(nextDate)} · ${nextSlot}${reasonText ? ` · Reason: ${reasonText}` : ""}`,
        previousDate: prevDate,
        previousTimeSlot: prevTimeSlot,
        previousClassLabel: classLabel,
        previousTutorName: prevTutorName,
        previousVehicleLabel: prevVehicleLabel,
        newDate: nextDate,
        newTimeSlot: nextSlot,
        reason: reasonText || undefined,
      });
    } else {
      booking.status = input.status;
      if (input.remarks !== undefined) booking.remarks = input.remarks;
      booking.history.push({
        at: new Date().toISOString(),
        by: input.actorName,
        fromStatus: prevStatus,
        toStatus: input.status,
        note: input.remarks || `Status changed to ${input.status}`,
      });
    }

    // PRD rule: only Completed sessions count toward course progress
    recalculateProgressForStudent(db, booking.studentId);
    const progress = db.courseProgress.find((p) => p.studentId === booking.studentId);

    addAudit(
      db,
      input.actorName,
      input.actorRole,
      input.status === "Rescheduled" ? "RESCHEDULE_CLASS" : "UPDATE_CLASS_STATUS",
      "class_booking",
      booking.id,
      `${booking.studentName} ${booking.classType} session: ${prevStatus} -> ${booking.status}`
    );

    return { ok: true, booking, progress };
  });
}

export async function updateLicenceTrackingRecord(input: {
  studentId: string;
  llrStatus: LlrStatus;
  llrNumber?: string;
  llrDate?: string;
  llrExpiryDate?: string;
  dlStatus: DlStatus;
  dlNumber?: string;
  dlScheduledDate?: string;
  dlDate?: string;
  document?: {
    documentType: "llr" | "dl";
    fileName: string;
    fileType: string;
    base64Content?: string;
  };
  actorName: string;
  actorRole: UserRole;
}): Promise<{ progress: CourseProgress; document?: StudentDocument } | null> {
  return mutateDb(async (db) => {
    const prog = db.courseProgress.find((p) => p.studentId === input.studentId);
    if (!prog) return null;

    prog.llrStatus = input.llrStatus;
    if (input.llrNumber !== undefined) prog.llrNumber = input.llrNumber;
    if (input.llrDate !== undefined) prog.llrDate = input.llrDate;
    if (input.llrExpiryDate !== undefined) prog.llrExpiryDate = input.llrExpiryDate;
    prog.dlStatus = input.dlStatus;
    if (input.dlNumber !== undefined) prog.dlNumber = input.dlNumber;
    if (input.dlScheduledDate !== undefined) prog.dlScheduledDate = input.dlScheduledDate;
    if (input.dlDate !== undefined) prog.dlDate = input.dlDate;

    let doc: StudentDocument | undefined;
    if (input.document && input.document.fileName) {
      const docsDir = path.join(getDataDir(), "documents", input.studentId);
      await fs.mkdir(docsDir, { recursive: true });
      const safeName = `${Date.now()}-${input.document.fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const diskPath = path.join(docsDir, safeName);
      if (input.document.base64Content) {
        const cleanB64 = input.document.base64Content.split(",").pop() || "";
        await fs.writeFile(diskPath, Buffer.from(cleanB64, "base64"));
      } else {
        await fs.writeFile(diskPath, `Document metadata placeholder: ${input.document.fileName}`);
      }

      doc = {
        id: uid("doc"),
        studentId: input.studentId,
        documentType: input.document.documentType,
        fileName: input.document.fileName,
        fileType: input.document.fileType || "application/pdf",
        storagePath: diskPath,
        uploadedBy: input.actorName,
        uploadedAt: new Date().toISOString(),
      };
      db.documents.unshift(doc);
    }

    addAudit(
      db,
      input.actorName,
      input.actorRole,
      "UPDATE_LICENCE_STATUS",
      "course_progress",
      prog.studentId,
      `Updated ${prog.studentName}: LLR=${prog.llrStatus}, DL=${prog.dlStatus}`
    );

    return { progress: prog, document: doc };
  });
}

export async function addVehicleLogRecord(input: {
  vehicleId: string;
  logDate: string;
  driverStaffId: string;
  studentId?: string;
  studentName?: string;
  classDetails?: string;
  timeSlot?: string;
  startOdometer: number;
  endOdometer: number;
  purpose: string;
  fuelLiters?: number;
  fuelCost?: number;
  maintenanceNote?: string;
  remarks?: string;
  actorName: string;
  actorRole: UserRole;
}): Promise<{ ok: true; log: VehicleLog } | { ok: false; error: string }> {
  if (input.endOdometer < input.startOdometer) {
    return {
      ok: false,
      error: "Ending odometer reading cannot be less than starting odometer reading.",
    };
  }

  return mutateDb((db) => {
    const vehicle = db.vehicles.find((v) => v.id === input.vehicleId);
    const driver = db.staff.find((s) => s.id === input.driverStaffId);
    const student = input.studentId
      ? db.students.find((s) => s.id === input.studentId)
      : undefined;
    if (!vehicle) return { ok: false, error: "Vehicle not found." };

    const resolvedStudentName =
      student?.fullName || input.studentName?.trim() || "";
    const distanceKm = input.endOdometer - input.startOdometer;
    const log: VehicleLog = {
      id: uid("vlog"),
      vehicleId: vehicle.id,
      registrationNumber: vehicle.registrationNumber,
      model: vehicle.model,
      logDate: input.logDate || todayIsoDate(),
      driverStaffId: driver?.id || "",
      driverName: driver?.fullName || "Unassigned",
      studentId: student?.id || input.studentId?.trim() || undefined,
      studentName: resolvedStudentName || undefined,
      classDetails: input.classDetails?.trim() || undefined,
      timeSlot: input.timeSlot?.trim() || undefined,
      startOdometer: input.startOdometer,
      endOdometer: input.endOdometer,
      distanceKm,
      purpose: input.purpose.trim() || "On-road training",
      fuelLiters: Number(input.fuelLiters || 0),
      fuelCost: Number(input.fuelCost || 0),
      maintenanceNote: input.maintenanceNote?.trim() || "",
      remarks: input.remarks?.trim() || "",
    };

    db.vehicleLogs.unshift(log);
    if (input.endOdometer > vehicle.currentOdometer) {
      vehicle.currentOdometer = input.endOdometer;
    }

    addAudit(
      db,
      input.actorName,
      input.actorRole,
      "LOG_VEHICLE_RUN",
      "vehicle_log",
      log.id,
      `Logged ${distanceKm} km for ${vehicle.registrationNumber} (${input.startOdometer} -> ${input.endOdometer})`
    );

    return { ok: true, log };
  });
}

export async function toggleVehicleStatusRecord(input: {
  vehicleId: string;
  status: "Active" | "In service" | "Inactive";
  actorName: string;
  actorRole: UserRole;
}) {
  return mutateDb((db) => {
    const v = db.vehicles.find((item) => item.id === input.vehicleId);
    if (!v) return null;
    v.status = input.status;
    addAudit(
      db,
      input.actorName,
      input.actorRole,
      "UPDATE_VEHICLE_STATUS",
      "vehicle",
      v.id,
      `Set ${v.registrationNumber} status to ${input.status}`
    );
    return v;
  });
}

export interface UploadedMediaInput {
  fileName: string;
  fileType?: string;
  base64Content: string;
}

async function saveUploadedMedia(
  folder: "vehicles" | "rc" | "tutors" | "tutor-dl" | "students" | "users",
  file?: UploadedMediaInput
): Promise<{ url: string; fileName: string } | null> {
  if (!file || !file.fileName || !file.base64Content) return null;
  const safeName = `${Date.now()}-${file.fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const cleanB64 = file.base64Content.split(",").pop() || "";
  const buffer = Buffer.from(cleanB64, "base64");
  const relPath = `${folder}/${safeName}`;

  if (isRemoteStoreEnabled()) {
    await uploadRemoteMedia(relPath, buffer, file.fileType || "application/octet-stream");
  }

  try {
    const uploadDir = path.join(getDataDir(), "uploads", folder);
    await fs.mkdir(uploadDir, { recursive: true });
    const diskPath = path.join(uploadDir, safeName);
    await fs.writeFile(diskPath, buffer);
  } catch {
    // Vercel read-only filesystem fallback uses remote Supabase Storage
  }

  return {
    url: `/api/files?path=${encodeURIComponent(relPath)}`,
    fileName: file.fileName,
  };
}

export async function addVehicleRecord(input: {
  registrationNumber: string;
  model: string;
  vehicleType: string;
  status?: "Active" | "In service";
  currentOdometer: number;
  assignedTutorId?: string;
  photo?: UploadedMediaInput;
  rcBook?: UploadedMediaInput;
  actorName: string;
  actorRole: UserRole;
}) {
  const savedPhoto = await saveUploadedMedia("vehicles", input.photo);
  const savedRc = await saveUploadedMedia("rc", input.rcBook);

  return mutateDb((db) => {
    const tutor = db.staff.find((s) => s.id === input.assignedTutorId);
    const vehicle: Vehicle = {
      id: uid("veh"),
      registrationNumber: input.registrationNumber.trim().toUpperCase(),
      model: input.model.trim(),
      vehicleType: input.vehicleType || "LMV Car",
      status: input.status === "In service" ? "In service" : "Active",
      currentOdometer: Math.max(0, Number(input.currentOdometer || 0)),
      assignedTutorId: tutor?.id,
      assignedTutorName: tutor?.fullName || "Unassigned",
      insuranceExpiry: "2027-06-30",
      permitExpiry: "2027-06-30",
      photoUrl: savedPhoto?.url,
      rcBookFileName: savedRc?.fileName,
      rcBookUrl: savedRc?.url,
    };
    db.vehicles.push(vehicle);
    addAudit(
      db,
      input.actorName,
      input.actorRole,
      "ADD_VEHICLE",
      "vehicle",
      vehicle.id,
      `Added vehicle ${vehicle.registrationNumber} (${vehicle.model})`
    );
    return vehicle;
  });
}

export async function updateVehicleMediaRecord(input: {
  vehicleId: string;
  photo?: UploadedMediaInput;
  rcBook?: UploadedMediaInput;
  actorName: string;
  actorRole: UserRole;
}) {
  const savedPhoto = await saveUploadedMedia("vehicles", input.photo);
  const savedRc = await saveUploadedMedia("rc", input.rcBook);

  return mutateDb((db) => {
    const v = db.vehicles.find((item) => item.id === input.vehicleId);
    if (!v) return null;
    if (savedPhoto) v.photoUrl = savedPhoto.url;
    if (savedRc) {
      v.rcBookUrl = savedRc.url;
      v.rcBookFileName = savedRc.fileName;
    }
    addAudit(
      db,
      input.actorName,
      input.actorRole,
      "UPDATE_VEHICLE_MEDIA",
      "vehicle",
      v.id,
      `Updated vehicle photo/RC book for ${v.registrationNumber}`
    );
    return v;
  });
}

export async function removeVehicleRecord(input: {
  vehicleId: string;
  actorName: string;
  actorRole: UserRole;
}): Promise<
  | { ok: true; removed: Vehicle }
  | { ok: false; status: number; error: string }
> {
  return mutateDb((db) => {
    const vehicle = db.vehicles.find((v) => v.id === input.vehicleId);
    if (!vehicle) {
      return { ok: false, status: 404, error: "Vehicle not found." };
    }

    const scheduledClasses = db.classBookings.filter(
      (b) => b.vehicleId === input.vehicleId && b.status === "Scheduled"
    );
    if (scheduledClasses.length > 0) {
      return {
        ok: false,
        status: 409,
        error: `Cannot remove ${vehicle.registrationNumber}: ${scheduledClasses.length} scheduled class(es) still assigned. Cancel or complete them first.`,
      };
    }

    db.vehicles = db.vehicles.filter((v) => v.id !== input.vehicleId);
    addAudit(
      db,
      input.actorName,
      input.actorRole,
      "REMOVE_VEHICLE",
      "vehicle",
      vehicle.id,
      `Removed vehicle ${vehicle.registrationNumber} (${vehicle.model})`
    );
    return { ok: true, removed: vehicle };
  });
}

export async function setStaffAttendanceRecord(input: {
  staffId?: string;
  markAllPresent?: boolean;
  attendanceDate: string;
  status: AttendanceStatus;
  checkIn?: string;
  checkOut?: string;
  remarks?: string;
  actorName: string;
  actorRole: UserRole;
}) {
  return mutateDb((db) => {
    const date = input.attendanceDate || todayIsoDate();
    const month = date.slice(0, 7);
    const isWorking =
      input.status === "Present" ||
      input.status === "Half day leave" ||
      input.status === "Permission" ||
      input.status === "Half-day";

    const targets = input.markAllPresent
      ? db.staff.filter((s) => s.status === "Active")
      : db.staff.filter((s) => s.id === input.staffId);

    for (const member of targets) {
      const existing = db.attendance.find(
        (a) => a.staffId === member.id && a.attendanceDate === date
      );
      if (existing) {
        existing.status = input.status;
        if (input.remarks !== undefined) existing.remarks = input.remarks;
        if (input.checkIn !== undefined) {
          existing.checkIn = input.checkIn.trim();
        } else if (isWorking && !existing.checkIn) {
          existing.checkIn = "08:30";
        } else if (!isWorking && input.checkOut === undefined) {
          existing.checkIn = "";
          existing.checkOut = "";
        }
        if (input.checkOut !== undefined) {
          existing.checkOut = input.checkOut.trim();
        }
      } else {
        db.attendance.push({
          id: uid("att"),
          staffId: member.id,
          staffName: member.fullName,
          designation: member.designation,
          attendanceDate: date,
          status: input.status,
          checkIn:
            input.checkIn !== undefined
              ? input.checkIn.trim()
              : isWorking
                ? "08:30"
                : "",
          checkOut: input.checkOut !== undefined ? input.checkOut.trim() : "",
          remarks: input.remarks || "",
        });
      }

      // Sync monthly payroll present days heuristic for current month
      const pay = db.payroll.find(
        (p) => p.staffId === member.id && p.periodMonth === month
      );
      if (pay) {
        const leaveOrAbsentCount = db.attendance.filter(
          (a) =>
            a.staffId === member.id &&
            a.attendanceDate.startsWith(month) &&
            (a.status === "Leave" || a.status === "Absent")
        ).length;
        const halfCount = db.attendance.filter(
          (a) =>
            a.staffId === member.id &&
            a.attendanceDate.startsWith(month) &&
            (a.status === "Half day leave" || a.status === "Half-day")
        ).length;
        pay.presentDays = Math.max(0, pay.workingDays - leaveOrAbsentCount - halfCount * 0.5);
        pay.netPayable = Math.max(
          0,
          Math.round((pay.baseSalary * pay.presentDays) / pay.workingDays) +
          pay.incentives -
          pay.deductions -
          pay.advances
        );
      }
    }

    addAudit(
      db,
      input.actorName,
      input.actorRole,
      input.markAllPresent ? "MARK_ALL_ATTENDANCE" : "UPDATE_ATTENDANCE",
      "staff_attendance",
      input.staffId || "all",
      `Attendance ${date}: ${
        input.markAllPresent
          ? "All Present"
          : `${targets[0]?.fullName} -> ${input.status}${
              input.checkIn || input.checkOut
                ? ` (${input.checkIn || "--:--"} - ${input.checkOut || "--:--"})`
                : ""
            }`
      }`
    );

    return { attendance: db.attendance, payroll: db.payroll };
  });
}

export async function addStaffMemberRecord(input: {
  fullName: string;
  designation: string;
  isTutor: boolean;
  mobile: string;
  email?: string;
  address?: string;
  baseSalary?: number;
  drivingLicenseNumber?: string;
  photo?: UploadedMediaInput;
  drivingLicensePhoto?: UploadedMediaInput;
  actorName: string;
  actorRole: UserRole;
}) {
  const savedPhoto = await saveUploadedMedia("tutors", input.photo);
  const savedDl = await saveUploadedMedia("tutor-dl", input.drivingLicensePhoto);

  return mutateDb((db) => {
    const member: StaffMember = {
      id: uid("stf"),
      fullName: input.fullName.trim(),
      designation: input.designation.trim(),
      isTutor: input.isTutor,
      mobile: normalizeMobile(input.mobile),
      email: input.email?.trim() || "",
      address: input.address?.trim() || "",
      joiningDate: todayIsoDate(),
      baseSalary: Math.max(0, Number(input.baseSalary || 0)),
      status: "Active",
      photoUrl: savedPhoto?.url,
      drivingLicenseNumber: input.drivingLicenseNumber?.trim() || "",
      drivingLicensePhotoUrl: savedDl?.url,
      drivingLicenseFileName: savedDl?.fileName,
    };
    db.staff.push(member);
    const month = currentMonthKey();
    db.payroll.push({
      id: uid("pay"),
      staffId: member.id,
      staffName: member.fullName,
      designation: member.designation,
      periodMonth: month,
      baseSalary: member.baseSalary,
      workingDays: 26,
      presentDays: 26,
      incentives: 0,
      deductions: 0,
      advances: 0,
      netPayable: member.baseSalary,
      status: "Draft",
    });
    db.attendance.push({
      id: uid("att"),
      staffId: member.id,
      staffName: member.fullName,
      designation: member.designation,
      attendanceDate: todayIsoDate(),
      status: "Present",
      checkIn: "08:30",
      checkOut: "",
      remarks: "",
    });
    addAudit(
      db,
      input.actorName,
      input.actorRole,
      "ADD_TUTOR",
      "staff",
      member.id,
      `Added tutor ${member.fullName} (${member.designation})`
    );
    return member;
  });
}

export async function updateTutorMediaRecord(input: {
  staffId: string;
  drivingLicenseNumber?: string;
  photo?: UploadedMediaInput;
  drivingLicensePhoto?: UploadedMediaInput;
  actorName: string;
  actorRole: UserRole;
}) {
  const savedPhoto = await saveUploadedMedia("tutors", input.photo);
  const savedDl = await saveUploadedMedia("tutor-dl", input.drivingLicensePhoto);

  return mutateDb((db) => {
    const member = db.staff.find((s) => s.id === input.staffId);
    if (!member) return null;
    if (input.drivingLicenseNumber !== undefined) {
      member.drivingLicenseNumber = input.drivingLicenseNumber.trim();
    }
    if (savedPhoto) member.photoUrl = savedPhoto.url;
    if (savedDl) {
      member.drivingLicensePhotoUrl = savedDl.url;
      member.drivingLicenseFileName = savedDl.fileName;
    }
    addAudit(
      db,
      input.actorName,
      input.actorRole,
      "UPDATE_TUTOR_MEDIA",
      "staff",
      member.id,
      `Updated photo/DL for tutor ${member.fullName}`
    );
    return member;
  });
}

export async function removeStaffMemberRecord(input: {
  staffId: string;
  actorName: string;
  actorRole: UserRole;
}): Promise<
  | {
    ok: true;
    removed: StaffMember;
    vehicles: Vehicle[];
    attendance: StaffAttendanceRecord[];
  }
  | { ok: false; status: number; error: string }
> {
  return mutateDb((db) => {
    const member = db.staff.find((s) => s.id === input.staffId);
    if (!member) {
      return { ok: false, status: 404, error: "Tutor not found." };
    }

    const scheduledClasses = db.classBookings.filter(
      (b) => b.tutorStaffId === input.staffId && b.status === "Scheduled"
    );
    if (scheduledClasses.length > 0) {
      return {
        ok: false,
        status: 409,
        error: `Cannot remove ${member.fullName}: ${scheduledClasses.length} scheduled class(es) still assigned. Cancel or complete them first.`,
      };
    }

    db.staff = db.staff.filter((s) => s.id !== input.staffId);
    db.attendance = db.attendance.filter((a) => a.staffId !== input.staffId);
    db.payroll = db.payroll.filter((p) => p.staffId !== input.staffId);
    db.vehicles.forEach((v) => {
      if (v.assignedTutorId === input.staffId) {
        v.assignedTutorId = undefined;
        v.assignedTutorName = "Unassigned";
      }
    });

    addAudit(
      db,
      input.actorName,
      input.actorRole,
      "REMOVE_TUTOR",
      "staff",
      member.id,
      `Removed tutor ${member.fullName} (${member.designation})`
    );

    return {
      ok: true,
      removed: member,
      vehicles: db.vehicles,
      attendance: db.attendance,
    };
  });
}

export async function updatePayrollRecord(input: {
  payrollId?: string;
  approveAllForMonth?: string;
  incentives?: number;
  deductions?: number;
  advances?: number;
  status?: "Draft" | "Approved" | "Paid";
  actorName: string;
  actorRole: UserRole;
}) {
  return mutateDb((db) => {
    if (input.approveAllForMonth) {
      db.payroll.forEach((p) => {
        if (p.periodMonth === input.approveAllForMonth) {
          p.status = "Approved";
          p.approvedBy = input.actorName;
          p.approvedAt = new Date().toISOString();
        }
      });
      addAudit(
        db,
        input.actorName,
        input.actorRole,
        "APPROVE_MONTHLY_PAYROLL",
        "payroll",
        input.approveAllForMonth,
        `Approved payroll for ${input.approveAllForMonth}`
      );
      return db.payroll;
    }

    const p = db.payroll.find((item) => item.id === input.payrollId);
    if (!p) return null;
    if (input.incentives !== undefined) p.incentives = Math.max(0, input.incentives);
    if (input.deductions !== undefined) p.deductions = Math.max(0, input.deductions);
    if (input.advances !== undefined) p.advances = Math.max(0, input.advances);
    p.netPayable = Math.max(
      0,
      Math.round((p.baseSalary * p.presentDays) / p.workingDays) +
      p.incentives -
      p.deductions -
      p.advances
    );
    if (input.status) {
      p.status = input.status;
      if (input.status !== "Draft") {
        p.approvedBy = input.actorName;
        p.approvedAt = new Date().toISOString();
      }
    }
    addAudit(
      db,
      input.actorName,
      input.actorRole,
      "UPDATE_PAYROLL",
      "payroll",
      p.id,
      `Updated payroll for ${p.staffName} (${p.periodMonth}): net ₹${p.netPayable}`
    );
    return p;
  });
}

export async function addFinanceEntryRecord(input: {
  transactionType: "income" | "expense";
  category: string;
  amount: number;
  transactionDate: string;
  paymentMode: PaymentMode;
  referenceNumber?: string;
  description: string;
  actorName: string;
  actorRole: UserRole;
}) {
  return mutateDb((db) => {
    const entry: IncomeExpenseEntry = {
      id: uid("fin"),
      transactionType: input.transactionType,
      category: input.category.trim() || (input.transactionType === "income" ? "Other Income" : "General Expense"),
      amount: Math.max(1, Number(input.amount)),
      transactionDate: input.transactionDate || todayIsoDate(),
      paymentMode: input.paymentMode || "Cash",
      referenceNumber: input.referenceNumber?.trim() || "",
      description: input.description.trim(),
      createdBy: input.actorName,
    };
    db.incomeExpenses.unshift(entry);
    addAudit(
      db,
      input.actorName,
      input.actorRole,
      "ADD_FINANCE_ENTRY",
      "income_expense",
      entry.id,
      `${entry.transactionType.toUpperCase()} ₹${entry.amount} (${entry.category}) — ${entry.description}`
    );
    return entry;
  });
}

export async function deleteFinanceEntryRecord(input: {
  id: string;
  actorName: string;
  actorRole: UserRole;
}) {
  return mutateDb((db) => {
    const idx = db.incomeExpenses.findIndex((item) => item.id === input.id);
    if (idx === -1) return false;
    const [removed] = db.incomeExpenses.splice(idx, 1);
    addAudit(
      db,
      input.actorName,
      input.actorRole,
      "DELETE_FINANCE_ENTRY",
      "income_expense",
      removed.id,
      `Deleted ${removed.transactionType} ₹${removed.amount} — ${removed.description}`
    );
    return true;
  });
}

export async function updateSettingsData(input: {
  schoolSettings?: Partial<SchoolSettings>;
  coursePackage?: Partial<CoursePackage> & { id: string };
  reminderTemplate?: Partial<ReminderTemplate> & { id: string };
  userAccount?: {
    id?: string;
    email?: string;
    fullName?: string;
    mobile?: string;
    role?: UserRole;
    status?: "active" | "inactive";
    password?: string;
    photo?: UploadedMediaInput;
    removePhoto?: boolean;
  };
  resetUserPassword?: {
    id: string;
    password: string;
  };
  deleteUserAccountId?: string;
  actorName: string;
  actorRole: UserRole;
}) {
  const savedUserPhoto = await saveUploadedMedia("users", input.userAccount?.photo);

  return mutateDb((db) => {
    if (input.schoolSettings) {
      db.schoolSettings = { ...db.schoolSettings, ...input.schoolSettings };
      addAudit(
        db,
        input.actorName,
        input.actorRole,
        "UPDATE_SCHOOL_SETTINGS",
        "school_settings",
        "1",
        "Updated school settings / course defaults / reminder rules"
      );
    }

    if (input.coursePackage) {
      const c = db.courses.find((item) => item.id === input.coursePackage!.id);
      if (c) {
        if (typeof input.coursePackage.name === "string" && input.coursePackage.name.trim()) {
          c.name = input.coursePackage.name.trim();
        }
        if (
          typeof input.coursePackage.feeAmount === "number" &&
          Number.isFinite(input.coursePackage.feeAmount) &&
          input.coursePackage.feeAmount >= 0
        ) {
          c.feeAmount = Math.round(input.coursePackage.feeAmount);
        }
        if (
          typeof input.coursePackage.sessionDurationMins === "number" &&
          Number.isFinite(input.coursePackage.sessionDurationMins) &&
          input.coursePackage.sessionDurationMins >= 1
        ) {
          c.sessionDurationMins = Math.round(input.coursePackage.sessionDurationMins);
        }
        if (
          typeof input.coursePackage.theorySessions === "number" &&
          Number.isFinite(input.coursePackage.theorySessions) &&
          input.coursePackage.theorySessions >= 0
        ) {
          c.theorySessions = Math.round(input.coursePackage.theorySessions);
        }
        if (
          typeof input.coursePackage.simulatorSessions === "number" &&
          Number.isFinite(input.coursePackage.simulatorSessions) &&
          input.coursePackage.simulatorSessions >= 0
        ) {
          c.simulatorSessions = Math.round(input.coursePackage.simulatorSessions);
        }
        if (
          typeof input.coursePackage.onroadSessions === "number" &&
          Number.isFinite(input.coursePackage.onroadSessions) &&
          input.coursePackage.onroadSessions >= 0
        ) {
          c.onroadSessions = Math.round(input.coursePackage.onroadSessions);
        }
        if (typeof input.coursePackage.active === "boolean") {
          c.active = input.coursePackage.active;
        }
        addAudit(
          db,
          input.actorName,
          input.actorRole,
          "UPDATE_COURSE_PACKAGE",
          "course",
          c.id,
          `Updated course ${c.name}: fee ₹${c.feeAmount}, ${c.sessionDurationMins} mins (${c.theorySessions}/${c.simulatorSessions}/${c.onroadSessions})`
        );
      }
    }

    if (input.reminderTemplate) {
      const t = db.reminderTemplates.find((item) => item.id === input.reminderTemplate!.id);
      if (t) {
        Object.assign(t, input.reminderTemplate);
        addAudit(
          db,
          input.actorName,
          input.actorRole,
          "UPDATE_REMINDER_TEMPLATE",
          "reminder_template",
          t.id,
          `Updated reminder template ${t.name}`
        );
      }
    }

    if (input.userAccount) {
      if (input.userAccount.id) {
        const u = db.users.find((item) => item.id === input.userAccount!.id);
        if (u) {
          if (input.userAccount.role) u.role = input.userAccount.role;
          if (input.userAccount.status) u.status = input.userAccount.status;
          if (typeof input.userAccount.fullName === "string" && input.userAccount.fullName.trim()) {
            u.fullName = input.userAccount.fullName.trim();
          }
          if (typeof input.userAccount.email === "string" && input.userAccount.email.trim()) {
            const normalizedEmail = input.userAccount.email.trim().toLowerCase();
            const duplicateEmail = db.users.some(
              (item) => item.id !== u.id && item.email.toLowerCase() === normalizedEmail
            );
            if (!duplicateEmail) {
              u.email = normalizedEmail;
            }
          }
          if (input.userAccount.mobile !== undefined) {
            u.mobile = normalizeMobile(input.userAccount.mobile || "");
          }
          if (input.userAccount.removePhoto) {
            u.photoUrl = undefined;
          } else if (savedUserPhoto) {
            u.photoUrl = savedUserPhoto.url;
          }
          if (
            typeof input.userAccount.password === "string" &&
            input.userAccount.password.length >= 4
          ) {
            u.passwordHash = hashPassword(input.userAccount.password);
          }
          addAudit(
            db,
            input.actorName,
            input.actorRole,
            "UPDATE_USER_ACCOUNT",
            "user",
            u.id,
            `Updated user ${u.fullName}: role=${u.role}, status=${u.status}`
          );
        }
      } else if (input.userAccount.email && input.userAccount.fullName) {
        const normalizedEmail = input.userAccount.email.trim().toLowerCase();
        const existing = db.users.find(
          (item) => item.email.toLowerCase() === normalizedEmail
        );
        if (!existing) {
          const newUser: UserAccount = {
            id: uid("usr"),
            email: normalizedEmail,
            fullName: input.userAccount.fullName.trim(),
            mobile: normalizeMobile(input.userAccount.mobile || ""),
            role: input.userAccount.role || "manager",
            branch: db.schoolSettings.branchName,
            status: "active",
            photoUrl: savedUserPhoto?.url,
            passwordHash:
              typeof input.userAccount.password === "string" &&
                input.userAccount.password.length >= 4
                ? hashPassword(input.userAccount.password)
                : undefined,
            lastLoginAt: "",
          };
          db.users.push(newUser);
          addAudit(
            db,
            input.actorName,
            input.actorRole,
            "CREATE_USER_ACCOUNT",
            "user",
            newUser.id,
            `Created CRM account ${newUser.email} (${newUser.role})`
          );
        }
      }
    }

    if (
      input.resetUserPassword?.id &&
      typeof input.resetUserPassword.password === "string" &&
      input.resetUserPassword.password.length >= 4
    ) {
      const target = db.users.find((item) => item.id === input.resetUserPassword!.id);
      if (target) {
        target.passwordHash = hashPassword(input.resetUserPassword.password);
        addAudit(
          db,
          input.actorName,
          input.actorRole,
          "RESET_USER_PASSWORD",
          "user",
          target.id,
          `Reset password for CRM account ${target.email}`
        );
      }
    }

    if (input.deleteUserAccountId) {
      const idx = db.users.findIndex((item) => item.id === input.deleteUserAccountId);
      if (idx !== -1) {
        const [removed] = db.users.splice(idx, 1);
        addAudit(
          db,
          input.actorName,
          input.actorRole,
          "DELETE_USER_ACCOUNT",
          "user",
          removed.id,
          `Removed CRM account ${removed.email} (${removed.role})`
        );
      }
    }

    return db;
  });
}
