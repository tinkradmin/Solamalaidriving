"use client";

import React, { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CrmShell } from "@/components/CrmShell";
import { StatusBadge } from "@/components/StatusBadge";
import { SessionUser } from "@/lib/auth/session";
import {
  Admission,
  ClassBooking,
  Enquiry,
  FeePayment,
  IncomeExpenseEntry,
  StaffAttendanceRecord,
  StaffMember,
  Vehicle,
  VehicleLog,
} from "@/types/crm";
import {
  calculateTimeDurationLabel,
  formatDateDisplay,
  formatINR,
  formatMobileDisplay,
  formatTimeDisplay,
  normalizeAttendanceStatus,
} from "@/lib/format";
import {
  STUDENT_EXCEL_COLUMNS,
  type StudentImportRowError,
} from "@/lib/import/student-excel-schema";

type ReportAdmission = Admission & {
  studentName?: string;
  registerNumber?: string;
};

type PreviewTab =
  | "admissions"
  | "payments"
  | "classes"
  | "vehicles"
  | "attendance"
  | "enquiries"
  | "finance";

interface ReportsClientProps {
  user: SessionUser;
  today: string;
  monthStart: string;
  enquiries: Enquiry[];
  admissions: ReportAdmission[];
  payments: FeePayment[];
  bookings: ClassBooking[];
  vehicles: Vehicle[];
  vehicleLogs: VehicleLog[];
  tutors: StaffMember[];
  attendance: StaffAttendanceRecord[];
  finance: IncomeExpenseEntry[];
}

type ReportScope =
  | "student_tracker"
  | "all"
  | "admissions"
  | "classes"
  | "vehicles"
  | "tutors"
  | "enquiries"
  | "finance";

function inRange(dateStr: string | undefined, from: string, to: string): boolean {
  if (!dateStr) return true;
  const d = dateStr.slice(0, 10);
  if (from && d < from) return false;
  if (to && d > to) return false;
  return true;
}

export function ReportsClient({
  user,
  today,
  monthStart,
  enquiries,
  admissions: initialAdmissions,
  payments: initialPayments,
  bookings,
  vehicles,
  vehicleLogs,
  tutors,
  attendance,
  finance,
}: ReportsClientProps) {
  const router = useRouter();
  const [admissions, setAdmissions] = useState<ReportAdmission[]>(initialAdmissions);
  const [payments, setPayments] = useState<FeePayment[]>(initialPayments);
  const [fromDate, setFromDate] = useState(monthStart);
  const [endDate, setEndDate] = useState(today);
  const [scope, setScope] = useState<ReportScope>("all");
  const [activePreview, setActivePreview] = useState<PreviewTab>("admissions");
  const [search, setSearch] = useState("");
  const [importOpen, setImportOpen] = useState(false);

  // Excel bulk student import state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [allowSharedFamilyNumber, setAllowSharedFamilyNumber] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [showFormatGuide, setShowFormatGuide] = useState(false);
  const [importResult, setImportResult] = useState<{
    importedCount: number;
    skippedCount: number;
    errorCount: number;
    errors: StudentImportRowError[];
    skipped: StudentImportRowError[];
    importedStudents: Array<{
      row: number;
      studentName: string;
      registerNumber: string;
      courseName: string;
    }>;
  } | null>(null);

  const filteredData = useMemo(() => {
    const q = search.trim().toLowerCase();
    const match = (...values: Array<string | undefined | null>) =>
      !q || values.some((v) => (v || "").toLowerCase().includes(q));

    return {
      admissions: admissions.filter(
        (a) =>
          inRange(a.admissionDate, fromDate, endDate) &&
          match(a.studentName, a.registerNumber, a.courseName)
      ),
      payments: payments.filter(
        (p) =>
          inRange(p.paymentDate, fromDate, endDate) &&
          match(p.studentName, p.registerNumber, p.receiptNumber, p.paymentMode, p.referenceNumber)
      ),
      bookings: bookings.filter(
        (b) =>
          inRange(b.bookingDate, fromDate, endDate) &&
          match(b.studentName, b.registerNumber, b.tutorName, b.vehicleLabel, b.classType, b.status)
      ),
      vehicleLogs: vehicleLogs.filter(
        (l) =>
          inRange(l.logDate, fromDate, endDate) &&
          match(l.registrationNumber, l.driverName, l.studentName, l.classDetails, l.timeSlot, l.purpose)
      ),
      attendance: attendance.filter(
        (a) =>
          inRange(a.attendanceDate, fromDate, endDate) &&
          match(a.staffName, a.designation, a.status)
      ),
      enquiries: enquiries.filter(
        (e) =>
          inRange(e.enquiryDate, fromDate, endDate) &&
          match(e.prospectName, e.mobile, e.courseInterest, e.source, e.status)
      ),
      finance: finance.filter(
        (f) =>
          inRange(f.transactionDate, fromDate, endDate) &&
          match(f.description, f.category, f.paymentMode, f.referenceNumber, f.transactionType)
      ),
    };
  }, [
    admissions,
    payments,
    bookings,
    vehicleLogs,
    attendance,
    enquiries,
    finance,
    fromDate,
    endDate,
    search,
  ]);

  const stats = useMemo(() => {
    const feeCollected = filteredData.payments.reduce((s, p) => s + p.amount, 0);
    const totalKm = filteredData.vehicleLogs.reduce((s, l) => s + l.distanceKm, 0);
    const income = filteredData.finance
      .filter((i) => i.transactionType === "income")
      .reduce((s, i) => s + i.amount, 0);
    const expense = filteredData.finance
      .filter((i) => i.transactionType === "expense")
      .reduce((s, i) => s + i.amount, 0);

    return {
      enqCount: filteredData.enquiries.length,
      admCount: filteredData.admissions.length,
      payCount: filteredData.payments.length,
      feeCollected,
      clsCount: filteredData.bookings.length,
      clsCompleted: filteredData.bookings.filter((b) => b.status === "Completed").length,
      vLogCount: filteredData.vehicleLogs.length,
      totalKm,
      attCount: filteredData.attendance.length,
      income,
      expense,
      net: income - expense,
    };
  }, [filteredData]);

  const activeTabExportUrl = useMemo(() => {
    const mapScope: Record<PreviewTab, ReportScope> = {
      admissions: "admissions",
      payments: "admissions",
      classes: "classes",
      vehicles: "vehicles",
      attendance: "tutors",
      enquiries: "enquiries",
      finance: "finance",
    };
    const params = new URLSearchParams();
    if (fromDate) params.set("from", fromDate);
    if (endDate) params.set("to", endDate);
    params.set("scope", mapScope[activePreview]);
    return `/api/reports/excel?${params.toString()}`;
  }, [activePreview, fromDate, endDate]);

  const previewTabs: Array<{
    id: PreviewTab;
    label: string;
    icon: string;
    count: number;
  }> = [
    { id: "admissions", label: "Admissions", icon: "school", count: filteredData.admissions.length },
    { id: "payments", label: "Fee Receipts", icon: "receipt_long", count: filteredData.payments.length },
    { id: "classes", label: "Classes", icon: "calendar_month", count: filteredData.bookings.length },
    { id: "vehicles", label: "Running Logs", icon: "directions_car", count: filteredData.vehicleLogs.length },
    { id: "attendance", label: "Attendance", icon: "fact_check", count: filteredData.attendance.length },
    { id: "enquiries", label: "Enquiries", icon: "person_search", count: filteredData.enquiries.length },
    { id: "finance", label: "Income & Expenses", icon: "account_balance_wallet", count: filteredData.finance.length },
  ];

  function applyPreset(preset: "month" | "last30" | "all") {
    if (preset === "all") {
      setFromDate("");
      setEndDate("");
      return;
    }
    const base = new Date(`${today}T00:00:00`);
    if (preset === "month") {
      setFromDate(monthStart);
      setEndDate(today);
    } else if (preset === "last30") {
      const start = new Date(base);
      start.setDate(start.getDate() - 30);
      setFromDate(start.toISOString().slice(0, 10));
      setEndDate(today);
    }
  }

  const downloadUrl = useMemo(() => {
    const params = new URLSearchParams();
    if (fromDate) params.set("from", fromDate);
    if (endDate) params.set("to", endDate);
    params.set("scope", scope);
    return `/api/reports/excel?${params.toString()}`;
  }, [fromDate, endDate, scope]);

  const invalidRange = Boolean(fromDate && endDate && endDate < fromDate);

  async function handleStudentExcelUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      setImportError("Please choose an Excel (.xlsx, .xls, or .csv) file first.");
      return;
    }

    setImporting(true);
    setImportError(null);
    setImportResult(null);
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append(
        "allowSharedFamilyNumber",
        allowSharedFamilyNumber ? "true" : "false"
      );

      const res = await fetch("/api/reports/import-students", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setImportError(data.error || "Unable to import students from Excel.");
        if (Array.isArray(data.errors) && data.errors.length > 0) {
          setImportResult({
            importedCount: 0,
            skippedCount: 0,
            errorCount: data.errors.length,
            errors: data.errors,
            skipped: [],
            importedStudents: [],
          });
        }
        return;
      }

      if (Array.isArray(data.admissions) && data.admissions.length > 0) {
        setAdmissions((prev) => [...data.admissions, ...prev]);
      }
      if (Array.isArray(data.payments) && data.payments.length > 0) {
        setPayments((prev) => [...data.payments, ...prev]);
      }

      setImportResult({
        importedCount: Number(data.importedCount || 0),
        skippedCount: Number(data.skippedCount || 0),
        errorCount: Number(data.errorCount || 0),
        errors: Array.isArray(data.errors) ? data.errors : [],
        skipped: Array.isArray(data.skipped) ? data.skipped : [],
        importedStudents: Array.isArray(data.importedStudents)
          ? data.importedStudents
          : [],
      });
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      if (Number(data.importedCount || 0) > 0) {
        router.refresh();
      }
    } catch {
      setImportError("Network error while uploading student Excel file.");
    } finally {
      setImporting(false);
    }
  }

  return (
    <CrmShell
      title="Reports & Excel export"
      subtitle={`${formatDateDisplay(today)} · Live CRM report viewer, date-range filters & Excel downloads`}
      user={user}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search student, receipt, tutor, vehicle..."
    >
      {/* Date Range & Export Controls */}
      <section className="animate-fade-slide-up bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Configure report date range
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Select From date and End date (supports future dates for scheduled classes), choose sheets, and download `.xlsx`.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-xs">
            <button
              type="button"
              onClick={() => applyPreset("month")}
              className="px-gutter-sm py-1 rounded border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container"
            >
              This month
            </button>
            <button
              type="button"
              onClick={() => applyPreset("last30")}
              className="px-gutter-sm py-1 rounded border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container"
            >
              Last 30 days
            </button>
            <button
              type="button"
              onClick={() => applyPreset("all")}
              className="px-gutter-sm py-1 rounded border border-light-outline-variant font-label text-label-sm text-light-on-surface-variant hover:bg-light-surface-container"
            >
              All dates
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-end">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">From date</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md text-light-on-surface"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">End date</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md text-light-on-surface"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">Report sheets</span>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as ReportScope)}
              className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md text-light-on-surface"
            >
              <option value="student_tracker">Student Tracker (Student Register &amp; Field Guide)</option>
              <option value="all">Full CRM Report (All Sheets)</option>
              <option value="admissions">Admissions &amp; Fee Payments</option>
              <option value="classes">Classes &amp; Course Progress</option>
              <option value="vehicles">Vehicles &amp; Running Logs</option>
              <option value="tutors">Tutors &amp; Attendance</option>
              {(user.role === "admin" || user.role === "manager" || user.role === "owner") && (
                <>
                  <option value="enquiries">Enquiries</option>
                  <option value="finance">Income &amp; Expenses</option>
                </>
              )}
            </select>
          </label>

          {invalidRange ? (
            <button
              type="button"
              disabled
              className="px-gutter-md py-gutter-sm rounded bg-light-surface-container text-light-on-surface-variant font-label text-label-lg cursor-not-allowed"
            >
              Invalid date range
            </button>
          ) : (
            <a
              href={downloadUrl}
              download
              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                download
              </span>
              <span>Download Excel (.xlsx)</span>
            </a>
          )}
        </div>

        {invalidRange && (
          <p role="alert" className="font-label text-label-md text-light-error">
            End date must be on or after From date.
          </p>
        )}
      </section>

      {/* Date Range Summary Preview (Clickable KPI Cards) */}
      <section aria-label="Report preview metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <button
          type="button"
          onClick={() => setActivePreview("admissions")}
          style={{ animationDelay: "50ms" }}
          className={`group animate-fade-slide-up text-left bg-light-surface-container-lowest rounded-md p-gutter-md shadow-sm hover:shadow-md hover:-translate-y-1 transition-all duration-200 flex items-center gap-gutter-md ${
            activePreview === "admissions" || activePreview === "payments"
              ? "border-2 border-light-primary ring-2 ring-light-primary/15"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-12 h-12 rounded-md bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-200">
            <span className="material-symbols-outlined text-[24px]" aria-hidden="true">school</span>
          </span>
          <div className="min-w-0">
            <p className="font-label text-label-sm text-light-on-surface-variant">Admissions &amp; fees</p>
            <p className="font-headline text-headline-sm text-light-on-surface tabular-nums">
              {stats.admCount} admissions
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums truncate">
              {formatINR(stats.feeCollected)} ({stats.payCount} receipts)
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActivePreview("classes")}
          style={{ animationDelay: "100ms" }}
          className={`group animate-fade-slide-up text-left bg-light-surface-container-lowest rounded-md p-gutter-md shadow-sm hover:shadow-md hover:-translate-y-1 transition-all duration-200 flex items-center gap-gutter-md ${
            activePreview === "classes"
              ? "border-2 border-light-primary ring-2 ring-light-primary/15"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-12 h-12 rounded-md bg-light-tertiary-container text-light-on-tertiary-container flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-200">
            <span className="material-symbols-outlined text-[24px]" aria-hidden="true">calendar_month</span>
          </span>
          <div className="min-w-0">
            <p className="font-label text-label-sm text-light-on-surface-variant">Classes</p>
            <p className="font-headline text-headline-sm text-light-on-surface tabular-nums">
              {stats.clsCount} sessions
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums truncate">
              {stats.clsCompleted} completed
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActivePreview("vehicles")}
          style={{ animationDelay: "150ms" }}
          className={`group animate-fade-slide-up text-left bg-light-surface-container-lowest rounded-md p-gutter-md shadow-sm hover:shadow-md hover:-translate-y-1 transition-all duration-200 flex items-center gap-gutter-md ${
            activePreview === "vehicles" || activePreview === "attendance"
              ? "border-2 border-light-primary ring-2 ring-light-primary/15"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-12 h-12 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-200">
            <span className="material-symbols-outlined text-[24px]" aria-hidden="true">directions_car</span>
          </span>
          <div className="min-w-0">
            <p className="font-label text-label-sm text-light-on-surface-variant">Vehicles &amp; tutors</p>
            <p className="font-headline text-headline-sm text-light-on-surface tabular-nums">
              {stats.totalKm} km logged
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums truncate">
              {vehicles.length} vehicles · {tutors.length} tutors ({stats.attCount} att.)
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActivePreview("finance")}
          style={{ animationDelay: "200ms" }}
          className={`group animate-fade-slide-up text-left bg-light-surface-container-lowest rounded-md p-gutter-md shadow-sm hover:shadow-md hover:-translate-y-1 transition-all duration-200 flex items-center gap-gutter-md ${
            activePreview === "enquiries" || activePreview === "finance"
              ? "border-2 border-light-primary ring-2 ring-light-primary/15"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-12 h-12 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-200">
            <span className="material-symbols-outlined text-[24px]" aria-hidden="true">account_balance</span>
          </span>
          <div className="min-w-0">
            <p className="font-label text-label-sm text-light-on-surface-variant">Enquiries &amp; cashflow</p>
            <p className="font-headline text-headline-sm text-light-on-surface tabular-nums">
              {formatINR(stats.net)} net
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums truncate">
              {stats.enqCount} enq · +{formatINR(stats.income)} / -{formatINR(stats.expense)}
            </p>
          </div>
        </button>
      </section>

      {/* Interactive Live Report Viewer */}
      <section
        style={{ animationDelay: "240ms" }}
        className="animate-fade-slide-up bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-sm overflow-hidden flex flex-col"
      >
        <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant bg-light-surface-container-low/50 flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Live report data
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {fromDate ? formatDateDisplay(fromDate) : "Start"} → {endDate ? formatDateDisplay(endDate) : "All dates"} · View records directly here or export as Excel
            </p>
          </div>
          {!invalidRange && (
            <a
              href={activeTabExportUrl}
              download
              className="inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded border border-light-primary text-light-primary bg-white hover:bg-light-secondary-container/40 font-label text-label-sm transition-colors whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">download</span>
              <span>Export {previewTabs.find((t) => t.id === activePreview)?.label} (.xlsx)</span>
            </a>
          )}
        </div>

        {/* Category Tabs */}
        <div className="px-gutter-lg py-gutter-sm border-b border-light-outline-variant bg-white flex flex-wrap gap-1.5 overflow-x-auto">
          {previewTabs.map((tab) => {
            const active = activePreview === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActivePreview(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-label text-label-sm transition-all whitespace-nowrap ${
                  active
                    ? "bg-light-primary text-light-on-primary shadow-sm"
                    : "bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface"
                }`}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">{tab.icon}</span>
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full font-mono text-[11px] tabular-nums ${
                    active ? "bg-white/20 text-white" : "bg-white text-light-on-surface"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Active Tab Table */}
        <div className="overflow-x-auto">
          {activePreview === "admissions" && (
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Date</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Student &amp; reg. no.</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Course</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right whitespace-nowrap">Course fee</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right whitespace-nowrap">Paid</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right whitespace-nowrap">Balance</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredData.admissions.length === 0 ? (
                  <tr><td colSpan={7} className="px-gutter-lg py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">No admissions found in this date range.</td></tr>
                ) : (
                  filteredData.admissions.map((a) => (
                    <tr key={a.id} className="hover:bg-light-surface-container-low/70 transition-colors">
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">{formatDateDisplay(a.admissionDate)}</td>
                      <td className="px-gutter-md py-gutter-sm">
                        <p className="font-label text-label-lg text-light-on-surface">{a.studentName || "Student"}</p>
                        <p className="font-mono text-[11px] text-light-primary tabular-nums">{formatMobileDisplay(a.registerNumber || "")}</p>
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface">{a.courseName}</td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-right tabular-nums">{formatINR(a.courseFee - a.discount)}</td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-success text-right tabular-nums">{formatINR(a.amountPaid)}</td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-right tabular-nums">{formatINR(a.balance)}</td>
                      <td className="px-gutter-md py-gutter-sm text-right">
                        <StatusBadge label={a.balance <= 0 ? "Paid" : "Balance Due"} tone={a.balance <= 0 ? "success" : "warning"} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activePreview === "payments" && (
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Date</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Receipt no.</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Student &amp; reg. no.</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Mode &amp; ref</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right whitespace-nowrap">Amount</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Recorded by</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredData.payments.length === 0 ? (
                  <tr><td colSpan={6} className="px-gutter-lg py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">No fee receipts found in this date range.</td></tr>
                ) : (
                  filteredData.payments.map((p) => (
                    <tr key={p.id} className="hover:bg-light-surface-container-low/70 transition-colors">
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">{formatDateDisplay(p.paymentDate)}</td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-primary whitespace-nowrap">{p.receiptNumber}</td>
                      <td className="px-gutter-md py-gutter-sm">
                        <p className="font-label text-label-lg text-light-on-surface">{p.studentName}</p>
                        <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">{formatMobileDisplay(p.registerNumber)}</p>
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant">{p.paymentMode}{p.referenceNumber ? ` · ${p.referenceNumber}` : ""}</td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-md text-success text-right tabular-nums whitespace-nowrap">+{formatINR(p.amount)}</td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant">{p.recordedBy}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activePreview === "classes" && (
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Date &amp; time</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Student</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Class</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Tutor &amp; vehicle</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredData.bookings.length === 0 ? (
                  <tr><td colSpan={5} className="px-gutter-lg py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">No scheduled classes found in this date range.</td></tr>
                ) : (
                  filteredData.bookings.map((b) => (
                    <tr key={b.id} className="hover:bg-light-surface-container-low/70 transition-colors">
                      <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                        <p className="font-mono text-mono-sm text-light-on-surface">{b.timeSlot}</p>
                        <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">{formatDateDisplay(b.bookingDate)}</p>
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <p className="font-label text-label-lg text-light-on-surface">{b.studentName}</p>
                        <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">{formatMobileDisplay(b.registerNumber)}</p>
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface capitalize">
                        {b.classType} {String(b.sessionNumber).padStart(2, "0")}/{String(b.totalSessionsForType).padStart(2, "0")}
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <p className="font-body text-body-sm text-light-on-surface">{b.tutorName}</p>
                        <p className="font-mono text-[11px] text-light-on-surface-variant">{b.vehicleLabel}</p>
                      </td>
                      <td className="px-gutter-md py-gutter-sm text-right">
                        <StatusBadge
                          label={b.status}
                          tone={b.status === "Completed" ? "success" : b.status === "Cancelled" ? "error" : b.status === "Rescheduled" ? "warning" : "info"}
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activePreview === "vehicles" && (
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Date &amp; time</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Vehicle</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Student &amp; class</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Tutor</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Odometer</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right whitespace-nowrap">Distance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredData.vehicleLogs.length === 0 ? (
                  <tr><td colSpan={6} className="px-gutter-lg py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">No vehicle running logs found in this date range.</td></tr>
                ) : (
                  filteredData.vehicleLogs.map((l) => (
                    <tr key={l.id} className="hover:bg-light-surface-container-low/70 transition-colors">
                      <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                        <p className="font-body text-body-sm text-light-on-surface tabular-nums">{formatDateDisplay(l.logDate)}</p>
                        <p className="font-mono text-[11px] text-light-primary">{l.timeSlot || "—"}</p>
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <p className="font-mono text-mono-sm text-light-on-surface">{l.registrationNumber}</p>
                        <p className="font-body text-body-sm text-light-on-surface-variant">{l.purpose}</p>
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <p className="font-label text-label-md text-light-on-surface">{l.studentName || "—"}</p>
                        {l.classDetails && <span className="font-body text-[11px] text-light-primary">{l.classDetails}</span>}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface">{l.driverName}</td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{l.startOdometer} → {l.endOdometer}</td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-md text-right tabular-nums">{l.distanceKm} km</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activePreview === "attendance" && (
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Date</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Tutor &amp; role</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">In time</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Out time</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredData.attendance.length === 0 ? (
                  <tr><td colSpan={5} className="px-gutter-lg py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">No attendance records found in this date range.</td></tr>
                ) : (
                  filteredData.attendance.map((a) => {
                    const normStatus = normalizeAttendanceStatus(a.status);
                    const duration = calculateTimeDurationLabel(a.checkIn, a.checkOut);
                    return (
                      <tr key={a.id} className="hover:bg-light-surface-container-low/70 transition-colors">
                        <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">{formatDateDisplay(a.attendanceDate)}</td>
                        <td className="px-gutter-md py-gutter-sm">
                          <p className="font-label text-label-lg text-light-on-surface">{a.staffName}</p>
                          <p className="font-body text-body-sm text-light-on-surface-variant">{a.designation}</p>
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface tabular-nums whitespace-nowrap">{a.checkIn ? formatTimeDisplay(a.checkIn) : "—"}</td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface tabular-nums whitespace-nowrap">
                          {a.checkOut ? formatTimeDisplay(a.checkOut) : "—"}
                          {duration && <span className="ml-2 px-1.5 py-0.5 rounded bg-light-secondary-container text-light-primary text-[11px]">{duration}</span>}
                        </td>
                        <td className="px-gutter-md py-gutter-sm text-right">
                          <StatusBadge
                            label={normStatus}
                            tone={normStatus === "Present" ? "success" : normStatus === "Half day leave" ? "info" : normStatus === "Permission" ? "neutral" : "warning"}
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {activePreview === "enquiries" && (
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Date</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Prospect &amp; mobile</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Course interest</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Source</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredData.enquiries.length === 0 ? (
                  <tr><td colSpan={5} className="px-gutter-lg py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">No enquiries found in this date range.</td></tr>
                ) : (
                  filteredData.enquiries.map((e) => (
                    <tr key={e.id} className="hover:bg-light-surface-container-low/70 transition-colors">
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">{formatDateDisplay(e.enquiryDate)}</td>
                      <td className="px-gutter-md py-gutter-sm">
                        <p className="font-label text-label-lg text-light-on-surface">{e.prospectName}</p>
                        <p className="font-mono text-[11px] text-light-primary tabular-nums">{formatMobileDisplay(e.mobile)}</p>
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface">{e.courseInterest}</td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant">{e.source}</td>
                      <td className="px-gutter-md py-gutter-sm text-right">
                        <StatusBadge
                          label={e.status}
                          tone={e.status === "Converted" ? "success" : e.status === "Follow-up Due" ? "warning" : e.status === "Not Interested" || e.status === "Unconverted" ? "error" : "info"}
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activePreview === "finance" && (
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Date</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Description &amp; category</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Mode &amp; ref</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Type</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right whitespace-nowrap">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredData.finance.length === 0 ? (
                  <tr><td colSpan={5} className="px-gutter-lg py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">No income/expense entries found in this date range.</td></tr>
                ) : (
                  filteredData.finance.map((item) => (
                    <tr key={item.id} className="hover:bg-light-surface-container-low/70 transition-colors">
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">{formatDateDisplay(item.transactionDate)}</td>
                      <td className="px-gutter-md py-gutter-sm">
                        <p className="font-label text-label-lg text-light-on-surface">{item.description}</p>
                        <p className="font-body text-body-sm text-light-on-surface-variant">{item.category}</p>
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant whitespace-nowrap">{item.paymentMode}{item.referenceNumber ? ` · ${item.referenceNumber}` : ""}</td>
                      <td className="px-gutter-md py-gutter-sm">
                        <StatusBadge label={item.transactionType === "income" ? "Income" : "Expense"} tone={item.transactionType === "income" ? "success" : "warning"} />
                      </td>
                      <td className={`px-gutter-md py-gutter-sm font-mono text-mono-md text-right tabular-nums whitespace-nowrap ${item.transactionType === "income" ? "text-success" : "text-light-error"}`}>
                        {item.transactionType === "income" ? "+" : "-"}{formatINR(item.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Collapsible Bulk Upload Existing Student Data (Excel) */}
      <section className="animate-fade-slide-up bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Upload existing student data (Excel)
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Bulk import existing students, fees, class progress, and LLR/DL details directly into Admissions &amp; Course Tracking.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-xs">
            <a
              href="/api/reports/import-students"
              download
              className="inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded border border-light-primary text-light-primary bg-light-secondary-container/40 hover:bg-light-secondary-container font-label text-label-sm transition-colors whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                download
              </span>
              <span>Sample Excel (.xlsx)</span>
            </a>
            <button
              type="button"
              onClick={() => setImportOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-sm transition-colors whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                {importOpen ? "expand_less" : "upload_file"}
              </span>
              <span>{importOpen ? "Hide import tool" : "Import Excel"}</span>
            </button>
          </div>
        </div>

        {importOpen && (
          <>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowFormatGuide((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-gutter-sm py-1 rounded border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {showFormatGuide ? "visibility_off" : "table_view"}
                </span>
                <span>{showFormatGuide ? "Hide format example" : "Show format example"}</span>
              </button>
            </div>

        <form
          onSubmit={handleStudentExcelUpload}
          className="rounded border border-dashed border-light-outline-variant bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-md"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs flex-1">
              <label
                htmlFor="student-excel-upload"
                className="font-label text-label-md text-light-on-surface"
              >
                Choose Excel file (.xlsx, .xls, or .csv)
              </label>
              <input
                ref={fileInputRef}
                id="student-excel-upload"
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  setSelectedFile(f);
                  setImportError(null);
                }}
                className="block w-full font-body text-body-sm text-light-on-surface file:mr-gutter-sm file:py-1.5 file:px-gutter-md file:rounded file:border file:border-light-outline-variant file:bg-white file:font-label file:text-label-md file:text-light-on-surface hover:file:bg-light-surface-container cursor-pointer"
              />
              {selectedFile && (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Selected: <strong>{selectedFile.name}</strong> ({Math.max(1, Math.round(selectedFile.size / 1024))} KB)
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={importing || !selectedFile}
              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                upload_file
              </span>
              <span>{importing ? "Importing students..." : "Upload & Import Students"}</span>
            </button>
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer self-start">
            <input
              type="checkbox"
              checked={allowSharedFamilyNumber}
              onChange={(e) => setAllowSharedFamilyNumber(e.target.checked)}
              className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
            />
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Allow shared family mobile numbers (creates register suffix like <code>-2</code> instead of skipping duplicate mobile rows)
            </span>
          </label>
        </form>

        {importError && (
          <div
            role="alert"
            className="rounded border border-light-error/40 bg-red-50 px-gutter-md py-gutter-sm font-label text-label-md text-light-error"
          >
            {importError}
          </div>
        )}

        {importResult && (
          <div className="rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex flex-wrap items-center gap-gutter-md">
              <span className="px-gutter-sm py-1 rounded-full bg-success-container text-on-success-container font-label text-label-md">
                Imported: {importResult.importedCount}
              </span>
              <span className="px-gutter-sm py-1 rounded-full bg-warning-container text-on-warning-container font-label text-label-md">
                Skipped (duplicate mobile): {importResult.skippedCount}
              </span>
              {importResult.errorCount > 0 && (
                <span className="px-gutter-sm py-1 rounded-full bg-red-100 text-red-800 font-label text-label-md">
                  Row errors: {importResult.errorCount}
                </span>
              )}
            </div>

            {importResult.importedStudents.length > 0 && (
              <p className="font-body text-body-sm text-light-on-surface">
                Added:{" "}
                {importResult.importedStudents
                  .slice(0, 8)
                  .map((s) => `${s.studentName} (${s.registerNumber} · ${s.courseName})`)
                  .join(", ")}
                {importResult.importedStudents.length > 8
                  ? ` and ${importResult.importedStudents.length - 8} more.`
                  : "."}
              </p>
            )}

            {(importResult.skipped.length > 0 || importResult.errors.length > 0) && (
              <div className="max-h-44 overflow-y-auto rounded border border-light-outline-variant bg-white p-gutter-sm flex flex-col gap-1">
                {[...importResult.errors, ...importResult.skipped].map((item, i) => (
                  <p key={`${item.row}-${i}`} className="font-body text-body-sm text-light-on-surface-variant">
                    <strong>Row {item.row}</strong>
                    {item.name ? ` (${item.name})` : ""}
                    {item.mobile ? ` [${item.mobile}]` : ""}: {item.reason}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

        {showFormatGuide && (
          <div className="flex flex-col gap-gutter-xs">
            <p className="font-label text-label-md text-light-on-surface">
              Supported Excel columns &amp; format example (Sheet 1: <code>Students</code>)
            </p>
            <div className="overflow-x-auto rounded border border-light-outline-variant">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-light-surface-container text-light-on-surface font-label text-label-sm border-b border-light-outline-variant">
                    <th className="px-gutter-sm py-2 whitespace-nowrap">Column Header</th>
                    <th className="px-gutter-sm py-2 whitespace-nowrap">Required</th>
                    <th className="px-gutter-sm py-2 whitespace-nowrap">Example Value</th>
                    <th className="px-gutter-sm py-2">Accepted Format &amp; Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant font-body text-body-sm bg-white">
                  {STUDENT_EXCEL_COLUMNS.map((col) => (
                    <tr key={col.header} className="hover:bg-light-surface-container-low/60">
                      <td className="px-gutter-sm py-1.5 font-label text-label-md text-light-on-surface whitespace-nowrap">
                        {col.header}
                      </td>
                      <td className="px-gutter-sm py-1.5 whitespace-nowrap">
                        {col.required ? (
                          <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-800 font-label text-label-sm">
                            Required
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm">
                            Optional
                          </span>
                        )}
                      </td>
                      <td className="px-gutter-sm py-1.5 font-mono text-mono-sm text-light-on-surface whitespace-nowrap">
                        {col.example}
                      </td>
                      <td className="px-gutter-sm py-1.5 text-light-on-surface-variant">
                        {col.description}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
          </>
        )}
      </section>
    </CrmShell>
  );
}
