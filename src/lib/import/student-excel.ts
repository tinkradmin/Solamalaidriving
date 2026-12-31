import * as XLSX from "xlsx";
import {
  DlStatus,
  LlrStatus,
  PaymentMode,
} from "@/types/crm";
import { isValidIndianMobile, normalizeMobile, todayIsoDate } from "@/lib/format";
import {
  type StudentImportRowError,
} from "@/lib/import/student-excel-schema";
import { buildStudentTrackerWorkbookBuffer } from "@/lib/export/student-tracker-workbook";

export type { StudentImportRowError };

export interface ParsedStudentImportRow {
  rowNumber: number;
  fullName: string;
  mobile: string;
  email: string;
  address: string;
  courseHint: string;
  admissionDate: string;
  courseFee?: number;
  discount: number;
  amountPaid: number;
  paymentMode: PaymentMode;
  status: "Active" | "Completed" | "Inactive";
  theoryCompleted: number;
  simulatorCompleted: number;
  onroadCompleted: number;
  llrStatus: LlrStatus;
  llrNumber: string;
  llrExpiryDate?: string;
  dlStatus: DlStatus;
  dlScheduledDate?: string;
  dlNumber: string;
  notes: string;
}

function normalizeHeaderKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\(inr\)/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function cellToString(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return "";
    return Number.isInteger(val) ? String(val) : String(val);
  }
  return String(val).trim();
}

function parseExcelDate(val: unknown): string | undefined {
  if (val === null || val === undefined || val === "") return undefined;

  if (typeof val === "number" && Number.isFinite(val)) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y >= 1990 && parsed.y <= 2100) {
      return `${String(parsed.y).padStart(4, "0")}-${String(parsed.m).padStart(
        2,
        "0"
      )}-${String(parsed.d).padStart(2, "0")}`;
    }
    return undefined;
  }

  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, "0");
    const d = String(val.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  const raw = cellToString(val);
  if (!raw) return undefined;

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(raw);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(
        d
      ).padStart(2, "0")}`;
    }
  }

  // DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(raw);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(
        d
      ).padStart(2, "0")}`;
    }
  }

  // Text date fallback (e.g., "15 Dec 2026")
  const timestamp = Date.parse(raw);
  if (!Number.isNaN(timestamp)) {
    const dt = new Date(timestamp);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(dt.getDate()).padStart(2, "0")}`;
  }

  return undefined;
}

function parseNumber(val: unknown): number | undefined {
  if (val === null || val === undefined || val === "") return undefined;
  if (typeof val === "number") {
    return Number.isFinite(val) ? val : undefined;
  }
  const cleaned = String(val).replace(/[₹,\s]/g, "");
  if (!cleaned) return undefined;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : undefined;
}

function normalizePaymentMode(raw: string): PaymentMode {
  const lower = raw.toLowerCase();
  if (lower.includes("upi") || lower.includes("gpay") || lower.includes("phonepe")) {
    return "UPI / GPay";
  }
  if (lower.includes("card")) return "Card";
  if (lower.includes("bank") || lower.includes("neft") || lower.includes("rtgs") || lower.includes("imps")) {
    return "Bank Transfer";
  }
  return "Cash";
}

function normalizeStudentStatus(raw: string): "Active" | "Completed" | "Inactive" {
  const lower = raw.toLowerCase();
  if (lower.includes("complet")) return "Completed";
  if (lower.includes("inact") || lower.includes("cancel") || lower.includes("drop")) {
    return "Inactive";
  }
  return "Active";
}

function normalizeLlrStatus(raw: string): LlrStatus {
  const lower = raw.toLowerCase();
  if (lower.includes("issu") || lower.includes("approv") || lower.includes("receiv")) {
    return "LLR Issued";
  }
  if (lower.includes("appl")) return "Applied";
  return "Not Applied";
}

function normalizeDlStatus(raw: string): DlStatus {
  const lower = raw.toLowerCase();
  if (lower.includes("issu") || lower.includes("pass") || lower.includes("complet")) {
    return "DL Issued";
  }
  if (lower.includes("sched")) return "DL Test Scheduled";
  if (lower.includes("appl")) return "Applied";
  return "Not Eligible";
}

const FIELD_ALIASES: Record<string, string[]> = {
  fullName: ["studentname", "fullname", "name", "learnername", "candidate"],
  mobile: ["mobile", "mobilenumber", "phonenumber", "phone", "contact", "registerno", "registernumber"],
  email: ["email", "emailid", "emailaddress"],
  address: ["address", "location", "city", "area"],
  courseHint: ["course", "coursename", "package", "coursepackage"],
  admissionDate: ["admissiondate", "joineddate", "joiningdate", "date"],
  courseFee: ["coursefee", "totalfee", "fee"],
  discount: ["discount", "concession"],
  amountPaid: ["amountpaid", "paid", "paidamount", "feespaid", "feepaid"],
  paymentMode: ["paymentmode", "mode", "paymode"],
  status: ["status", "studentstatus", "admissionstatus"],
  theoryCompleted: ["theorycompleted", "theory", "theoryclasses"],
  simulatorCompleted: ["simulatorcompleted", "simulator", "simulatorclasses"],
  onroadCompleted: ["onroadcompleted", "onroad", "onroadclasses", "drivingcompleted"],
  llrStatus: ["llrstatus"],
  llrNumber: ["llrnumber", "llrno"],
  llrExpiryDate: ["llrexpiringdate", "llrexpirydate", "llrexpiry"],
  dlStatus: ["dlstatus"],
  dlScheduledDate: ["dlscheduleddate", "dltestdate", "dlscheduled"],
  dlNumber: ["dlnumber", "dlno"],
  notes: ["notes", "remarks", "comment", "comments"],
};

function getRowField(normalizedMap: Map<string, unknown>, field: keyof typeof FIELD_ALIASES): unknown {
  const aliases = FIELD_ALIASES[field];
  for (const alias of aliases) {
    if (normalizedMap.has(alias)) {
      return normalizedMap.get(alias);
    }
  }
  return undefined;
}

export function parseStudentWorkbook(buffer: Buffer): {
  rows: ParsedStudentImportRow[];
  errors: StudentImportRowError[];
} {
  const workbook = XLSX.read(buffer, { type: "buffer" });
  const preferredSheetName =
    workbook.SheetNames.find(
      (n) => n.toLowerCase() === "student register" || n.toLowerCase() === "students"
    ) ||
    workbook.SheetNames.find((n) => !n.toLowerCase().includes("guide")) ||
    workbook.SheetNames[0];

  if (!preferredSheetName) {
    return {
      rows: [],
      errors: [{ row: 1, reason: "Excel workbook does not contain any readable sheets." }],
    };
  }

  const sheet = workbook.Sheets[preferredSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
  });

  if (matrix.length === 0) {
    return {
      rows: [],
      errors: [{ row: 2, reason: "The uploaded sheet contains no data rows." }],
    };
  }

  // Auto-detect header row (row 1 for flat sheets, or row 7 for Driving School Student Tracker)
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(matrix.length, 20); i += 1) {
    const normalizedCells = (matrix[i] || []).map((cell) =>
      normalizeHeaderKey(cellToString(cell))
    );
    const hasName = normalizedCells.some((h) => FIELD_ALIASES.fullName.includes(h));
    const hasMobile = normalizedCells.some((h) => FIELD_ALIASES.mobile.includes(h));
    if (hasName && hasMobile) {
      headerRowIdx = i;
      break;
    }
  }

  const headerKeys = (matrix[headerRowIdx] || []).map((cell) =>
    normalizeHeaderKey(cellToString(cell))
  );
  const dataMatrix = matrix.slice(headerRowIdx + 1);

  if (dataMatrix.length === 0) {
    return {
      rows: [],
      errors: [
        {
          row: headerRowIdx + 2,
          reason: "The uploaded sheet contains no data rows below the header.",
        },
      ],
    };
  }

  const today = todayIsoDate();
  const rows: ParsedStudentImportRow[] = [];
  const errors: StudentImportRowError[] = [];

  dataMatrix.forEach((rawCells, idx) => {
    const rowNumber = headerRowIdx + 2 + idx;
    const normalizedMap = new Map<string, unknown>();
    headerKeys.forEach((key, colIdx) => {
      if (key) {
        normalizedMap.set(key, rawCells?.[colIdx] ?? "");
      }
    });

    const fullName = cellToString(getRowField(normalizedMap, "fullName"));
    const mobileRaw = cellToString(getRowField(normalizedMap, "mobile"));
    const normalizedMob = normalizeMobile(mobileRaw);

    // Ignore blank rows (including pre-formatted template rows whose Balance Due formula evaluates to "" or 0)
    const anyMeaningfulValue = Array.from(normalizedMap.entries()).some(([key, v]) => {
      if (key === "balancedue") return false;
      return cellToString(v) !== "";
    });
    if (!anyMeaningfulValue) {
      return;
    }

    if (fullName.length < 2) {
      errors.push({
        row: rowNumber,
        name: fullName || undefined,
        mobile: mobileRaw || undefined,
        reason: "Student Name is required (minimum 2 characters).",
      });
      return;
    }

    if (!isValidIndianMobile(normalizedMob)) {
      errors.push({
        row: rowNumber,
        name: fullName,
        mobile: mobileRaw || undefined,
        reason: "Invalid Mobile number (must be a valid 10-digit Indian mobile starting with 6–9).",
      });
      return;
    }

    const admissionDateRaw = getRowField(normalizedMap, "admissionDate");
    const admissionDate = parseExcelDate(admissionDateRaw) || today;

    const courseFeeNum = parseNumber(getRowField(normalizedMap, "courseFee"));
    const discountNum = Math.max(0, parseNumber(getRowField(normalizedMap, "discount")) ?? 0);
    const amountPaidNum = Math.max(0, parseNumber(getRowField(normalizedMap, "amountPaid")) ?? 0);

    const llrNumber = cellToString(getRowField(normalizedMap, "llrNumber"));
    const llrExpiryDate = parseExcelDate(getRowField(normalizedMap, "llrExpiryDate"));
    const rawLlrStatus = cellToString(getRowField(normalizedMap, "llrStatus"));
    const llrStatus: LlrStatus = rawLlrStatus
      ? normalizeLlrStatus(rawLlrStatus)
      : llrNumber
      ? "LLR Issued"
      : "Not Applied";

    const dlNumber = cellToString(getRowField(normalizedMap, "dlNumber"));
    const dlScheduledDate = parseExcelDate(getRowField(normalizedMap, "dlScheduledDate"));
    const rawDlStatus = cellToString(getRowField(normalizedMap, "dlStatus"));
    const dlStatus: DlStatus = rawDlStatus
      ? normalizeDlStatus(rawDlStatus)
      : dlNumber
      ? "DL Issued"
      : dlScheduledDate
      ? "DL Test Scheduled"
      : "Not Eligible";

    rows.push({
      rowNumber,
      fullName,
      mobile: normalizedMob,
      email: cellToString(getRowField(normalizedMap, "email")),
      address: cellToString(getRowField(normalizedMap, "address")) || "Madurai",
      courseHint: cellToString(getRowField(normalizedMap, "courseHint")),
      admissionDate,
      courseFee: courseFeeNum !== undefined && courseFeeNum >= 0 ? courseFeeNum : undefined,
      discount: discountNum,
      amountPaid: amountPaidNum,
      paymentMode: normalizePaymentMode(cellToString(getRowField(normalizedMap, "paymentMode"))),
      status: normalizeStudentStatus(cellToString(getRowField(normalizedMap, "status"))),
      theoryCompleted: Math.max(
        0,
        Math.round(parseNumber(getRowField(normalizedMap, "theoryCompleted")) ?? 0)
      ),
      simulatorCompleted: Math.max(
        0,
        Math.round(parseNumber(getRowField(normalizedMap, "simulatorCompleted")) ?? 0)
      ),
      onroadCompleted: Math.max(
        0,
        Math.round(parseNumber(getRowField(normalizedMap, "onroadCompleted")) ?? 0)
      ),
      llrStatus,
      llrNumber,
      llrExpiryDate,
      dlStatus,
      dlScheduledDate,
      dlNumber,
      notes: cellToString(getRowField(normalizedMap, "notes")),
    });
  });

  return { rows, errors };
}

export async function buildStudentTemplateWorkbook(): Promise<Buffer> {
  return buildStudentTrackerWorkbookBuffer(
    [
      {
        studentName: "Arjun Kumar",
        mobile: "9876543210",
        course: "Basic",
        admissionDate: "2026-11-15",
        address: "Anna Nagar, Madurai",
        email: "arjun@example.com",
        courseFee: 8500,
        discount: 500,
        amountPaid: 5000,
        paymentMode: "UPI / GPay",
        status: "Active",
        theoryCompleted: 3,
        simulatorCompleted: 4,
        onroadCompleted: 6,
        llrStatus: "LLR Issued",
        llrNumber: "TN58-2026-00145",
        llrExpiryDate: "2027-05-14",
        dlStatus: "DL Test Scheduled",
        dlScheduledDate: "2026-12-28",
        dlNumber: "",
        notes: "Batch morning 9 AM",
      },
      {
        studentName: "Priya Dharshini",
        mobile: "9842156789",
        course: "Advanced",
        admissionDate: "2026-10-05",
        address: "KK Nagar, Madurai",
        email: "priya.d@example.com",
        courseFee: 10500,
        discount: 0,
        amountPaid: 10500,
        paymentMode: "Card",
        status: "Completed",
        theoryCompleted: 3,
        simulatorCompleted: 6,
        onroadCompleted: 10,
        llrStatus: "LLR Issued",
        llrNumber: "TN58-2026-00092",
        llrExpiryDate: "2027-04-04",
        dlStatus: "DL Issued",
        dlScheduledDate: "2026-11-20",
        dlNumber: "TN58-2026-00712",
        notes: "Evening 5 PM batch; passed first attempt",
      },
    ],
    {
      title: "Driving School Student Tracker",
      blankFormulaRows: 45,
    }
  );
}
