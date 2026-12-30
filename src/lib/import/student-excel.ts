import * as XLSX from "xlsx";
import {
  DlStatus,
  LlrStatus,
  PaymentMode,
} from "@/types/crm";
import { isValidIndianMobile, normalizeMobile, todayIsoDate } from "@/lib/format";
import {
  STUDENT_EXCEL_COLUMNS,
  type StudentImportRowError,
} from "@/lib/import/student-excel-schema";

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
    workbook.SheetNames.find((n) => n.toLowerCase() === "students") ||
    workbook.SheetNames.find((n) => !n.toLowerCase().includes("guide")) ||
    workbook.SheetNames[0];

  if (!preferredSheetName) {
    return {
      rows: [],
      errors: [{ row: 1, reason: "Excel workbook does not contain any readable sheets." }],
    };
  }

  const sheet = workbook.Sheets[preferredSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
  });

  if (rawRows.length === 0) {
    return {
      rows: [],
      errors: [{ row: 2, reason: "The uploaded sheet contains no data rows." }],
    };
  }

  const today = todayIsoDate();
  const rows: ParsedStudentImportRow[] = [];
  const errors: StudentImportRowError[] = [];

  rawRows.forEach((rawRow, idx) => {
    const rowNumber = idx + 2; // Header is row 1
    const normalizedMap = new Map<string, unknown>();
    for (const [key, value] of Object.entries(rawRow)) {
      normalizedMap.set(normalizeHeaderKey(key), value);
    }

    const fullName = cellToString(getRowField(normalizedMap, "fullName"));
    const mobileRaw = cellToString(getRowField(normalizedMap, "mobile"));
    const normalizedMob = normalizeMobile(mobileRaw);

    // Ignore completely blank trailing rows
    const anyValue = Array.from(normalizedMap.values()).some(
      (v) => cellToString(v) !== ""
    );
    if (!anyValue) {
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

export function buildStudentTemplateWorkbook(): Buffer {
  const wb = XLSX.utils.book_new();

  const sampleRows = [
    {
      "Student Name": "Arjun Kumar",
      Mobile: "9876543210",
      Course: "Basic",
      "Admission Date": "2026-11-15",
      Address: "Anna Nagar, Madurai",
      Email: "arjun@example.com",
      "Course Fee": 8500,
      Discount: 500,
      "Amount Paid": 5000,
      "Payment Mode": "UPI / GPay",
      Status: "Active",
      "Theory Completed": 3,
      "Simulator Completed": 4,
      "On-Road Completed": 6,
      "LLR Status": "LLR Issued",
      "LLR Number": "TN58-2026-00145",
      "LLR Expiring Date": "2027-05-14",
      "DL Status": "DL Test Scheduled",
      "DL Scheduled Date": "2026-12-28",
      "DL Number": "",
      Notes: "Morning 9 AM batch",
    },
    {
      "Student Name": "Priya Dharshini",
      Mobile: "9842156789",
      Course: "Advanced",
      "Admission Date": "2026-09-10",
      Address: "KK Nagar, Madurai",
      Email: "",
      "Course Fee": 10500,
      Discount: 0,
      "Amount Paid": 10500,
      "Payment Mode": "Cash",
      Status: "Completed",
      "Theory Completed": 3,
      "Simulator Completed": 6,
      "On-Road Completed": 10,
      "LLR Status": "LLR Issued",
      "LLR Number": "TN58-2026-00089",
      "LLR Expiring Date": "2027-03-09",
      "DL Status": "DL Issued",
      "DL Scheduled Date": "2026-11-02",
      "DL Number": "TN58-2026-00891",
      Notes: "Course and DL completed",
    },
  ];

  const studentsSheet = XLSX.utils.json_to_sheet(sampleRows);
  const studentHeaders = Object.keys(sampleRows[0]);
  studentsSheet["!cols"] = studentHeaders.map((h) => ({
    wch: Math.max(h.length + 4, 18),
  }));
  XLSX.utils.book_append_sheet(wb, studentsSheet, "Students");

  const guideRows = STUDENT_EXCEL_COLUMNS.map((col) => ({
    "Column Header": col.header,
    Requirement: col.required ? "Required" : "Optional",
    "Example Value": col.example,
    "Format & Accepted Values": col.description,
  }));
  const guideSheet = XLSX.utils.json_to_sheet(guideRows);
  guideSheet["!cols"] = [
    { wch: 24 },
    { wch: 14 },
    { wch: 24 },
    { wch: 62 },
  ];
  XLSX.utils.book_append_sheet(wb, guideSheet, "Format Guide");

  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
