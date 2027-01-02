import type { AttendanceStatus } from "@/types/crm";

export function formatINR(amount: number): string {
  const num = Number.isFinite(amount) ? Math.round(amount) : 0;
  return "₹" + num.toLocaleString("en-IN");
}

export function formatDateDisplay(isoDate?: string | null): string {
  if (!isoDate) return "—";
  const parsed = new Date(isoDate.length === 10 ? `${isoDate}T00:00:00` : isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function normalizeMobile(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
}

export function formatMobileDisplay(raw: string): string {
  const digits = normalizeMobile(raw);
  if (digits.length === 10) {
    return `${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return raw;
}

export function isValidIndianMobile(raw: string): boolean {
  const digits = normalizeMobile(raw);
  return /^[6-9]\d{9}$/.test(digits);
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysIsoDate(isoDate: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate || "");
  const base = match
    ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days))
    : new Date(Date.now() + days * 86400000);
  const y = base.getUTCFullYear();
  const m = String(base.getUTCMonth() + 1).padStart(2, "0");
  const d = String(base.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function currentMonthKey(): string {
  return todayIsoDate().slice(0, 7);
}

/**
 * Parses a time slot label such as "09.00 am to 10.00 am" or "09:00 – 09:45"
 * into [startMinutes, endMinutes] from midnight.
 */
export function parseTimeSlotMinutes(slot: string): [number, number] | null {
  const matches = [...slot.matchAll(/(\d{1,2})[:.](\d{2})\s*(am|pm)?/gi)];
  if (matches.length < 2) return null;

  const toMinutes = (m: RegExpMatchArray): number | null => {
    const hour = Number(m[1]);
    const minute = Number(m[2]);
    const meridiem = m[3]?.toLowerCase();
    if (!Number.isFinite(hour) || !Number.isFinite(minute) || minute < 0 || minute > 59) {
      return null;
    }
    if (meridiem === "am") {
      if (hour < 1 || hour > 12) return null;
      return (hour === 12 ? 0 : hour) * 60 + minute;
    }
    if (meridiem === "pm") {
      if (hour < 1 || hour > 12) return null;
      return (hour === 12 ? 12 : hour + 12) * 60 + minute;
    }
    if (hour < 0 || hour > 23) return null;
    return hour * 60 + minute;
  };

  const start = toMinutes(matches[0]);
  const end = toMinutes(matches[1]);
  if (start === null || end === null || end <= start) return null;
  return [start, end];
}

export function doTimeSlotsOverlap(slotA: string, slotB: string): boolean {
  if (slotA.trim() === slotB.trim()) return true;
  const rangeA = parseTimeSlotMinutes(slotA);
  const rangeB = parseTimeSlotMinutes(slotB);
  if (!rangeA || !rangeB) return false;
  return rangeA[0] < rangeB[1] && rangeB[0] < rangeA[1];
}

export function getCurrentIstDateAndMinutes(now: Date = new Date()): {
  date: string;
  minutes: number;
} {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || "00";
  const year = get("year");
  const month = get("month");
  const day = get("day");
  const rawHour = Number(get("hour"));
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(get("minute"));
  return {
    date: `${year}-${month}-${day}`,
    minutes: hour * 60 + minute,
  };
}

/**
 * Returns true if the given bookingDate (YYYY-MM-DD) and timeSlot
 * (e.g. "08.00 am to 09.00 am") is in the past or has already started
 * relative to current IST time (Asia/Kolkata).
 */
export function isClassSlotInPast(
  bookingDate: string,
  timeSlot: string,
  now: Date = new Date()
): boolean {
  if (!bookingDate) return true;
  const { date: istToday, minutes: istMinutes } = getCurrentIstDateAndMinutes(now);
  if (bookingDate < istToday) return true;
  if (bookingDate > istToday) return false;
  const range = parseTimeSlotMinutes(timeSlot);
  if (!range) return false;
  return range[0] <= istMinutes;
}

export const ATTENDANCE_OPTIONS: Array<"Present" | "Leave" | "Half day leave" | "Permission"> = [
  "Present",
  "Leave",
  "Half day leave",
  "Permission",
];

export function normalizeAttendanceStatus(
  status?: AttendanceStatus | null
): "Present" | "Leave" | "Half day leave" | "Permission" {
  if (status === "Leave" || status === "Absent") return "Leave";
  if (status === "Half day leave" || status === "Half-day") return "Half day leave";
  if (status === "Permission") return "Permission";
  return "Present";
}

export function getInitials(name?: string | null): string {
  return (
    (name || "")
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "?"
  );
}

export function formatTimeDisplay(hhmm?: string | null): string {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return "";
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const period = h >= 12 ? "pm" : "am";
  const hour12 = h % 12 || 12;
  return `${String(hour12).padStart(2, "0")}:${mStr} ${period}`;
}

export function calculateTimeDurationLabel(
  inTime?: string | null,
  outTime?: string | null
): string {
  if (!inTime || !outTime) return "";
  if (!/^\d{2}:\d{2}$/.test(inTime) || !/^\d{2}:\d{2}$/.test(outTime)) return "";
  const [inH, inM] = inTime.split(":").map(Number);
  const [outH, outM] = outTime.split(":").map(Number);
  const diff = outH * 60 + outM - (inH * 60 + inM);
  if (diff < 0) return "";
  const hrs = Math.floor(diff / 60);
  const mins = diff % 60;
  return `${hrs}h ${String(mins).padStart(2, "0")}m`;
}
