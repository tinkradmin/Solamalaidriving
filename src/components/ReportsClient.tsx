"use client";

import React, { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CrmShell } from "@/components/CrmShell";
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
import { formatDateDisplay, formatINR } from "@/lib/format";
import {
  STUDENT_EXCEL_COLUMNS,
  type StudentImportRowError,
} from "@/lib/import/student-excel-schema";

interface ReportsClientProps {
  user: SessionUser;
  today: string;
  monthStart: string;
  enquiries: Enquiry[];
  admissions: Admission[];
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
  const [admissions, setAdmissions] = useState<Admission[]>(initialAdmissions);
  const [payments, setPayments] = useState<FeePayment[]>(initialPayments);
  const [fromDate, setFromDate] = useState(monthStart);
  const [endDate, setEndDate] = useState(today);
  const [scope, setScope] = useState<ReportScope>("all");

  // Excel bulk student import state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [allowSharedFamilyNumber, setAllowSharedFamilyNumber] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [showFormatGuide, setShowFormatGuide] = useState(true);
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

  const stats = useMemo(() => {
    const enq = enquiries.filter((e) => inRange(e.enquiryDate, fromDate, endDate));
    const adm = admissions.filter((a) => inRange(a.admissionDate, fromDate, endDate));
    const pay = payments.filter((p) => inRange(p.paymentDate, fromDate, endDate));
    const cls = bookings.filter((b) => inRange(b.bookingDate, fromDate, endDate));
    const vLogs = vehicleLogs.filter((l) => inRange(l.logDate, fromDate, endDate));
    const att = attendance.filter((a) => inRange(a.attendanceDate, fromDate, endDate));
    const fin = finance.filter((f) => inRange(f.transactionDate, fromDate, endDate));

    const feeCollected = pay.reduce((s, p) => s + p.amount, 0);
    const totalKm = vLogs.reduce((s, l) => s + l.distanceKm, 0);
    const income = fin
      .filter((i) => i.transactionType === "income")
      .reduce((s, i) => s + i.amount, 0);
    const expense = fin
      .filter((i) => i.transactionType === "expense")
      .reduce((s, i) => s + i.amount, 0);

    return {
      enqCount: enq.length,
      admCount: adm.length,
      payCount: pay.length,
      feeCollected,
      clsCount: cls.length,
      clsCompleted: cls.filter((b) => b.status === "Completed").length,
      vLogCount: vLogs.length,
      totalKm,
      attCount: att.length,
      income,
      expense,
      net: income - expense,
    };
  }, [
    fromDate,
    endDate,
    enquiries,
    admissions,
    payments,
    bookings,
    vehicleLogs,
    attendance,
    finance,
  ]);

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
      subtitle={`${formatDateDisplay(today)} · Filter by From date and End date (past, present, or future)`}
      user={user}
    >
      {/* Date Range & Export Controls */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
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

      {/* Date Range Summary Preview */}
      <section aria-label="Report preview metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
          <p className="font-label text-label-md text-light-on-surface-variant">Admissions &amp; fees</p>
          <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
            {stats.admCount} admissions
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {formatINR(stats.feeCollected)} collected ({stats.payCount} receipts)
          </p>
        </article>

        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
          <p className="font-label text-label-md text-light-on-surface-variant">Scheduled &amp; completed classes</p>
          <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
            {stats.clsCount} sessions
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {stats.clsCompleted} marked completed
          </p>
        </article>

        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
          <p className="font-label text-label-md text-light-on-surface-variant">Vehicles &amp; tutors</p>
          <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
            {stats.totalKm} km logged
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {vehicles.length} vehicles · {tutors.length} tutors ({stats.attCount} attendance logs)
          </p>
        </article>

        {user.role === "admin" || user.role === "manager" || user.role === "owner" ? (
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
            <p className="font-label text-label-md text-light-on-surface-variant">Enquiries &amp; cashflow</p>
            <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
              {formatINR(stats.net)} net
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              {stats.enqCount} enquiries · +{formatINR(stats.income)} / -{formatINR(stats.expense)}
            </p>
          </article>
        ) : (
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
            <p className="font-label text-label-md text-light-on-surface-variant">Selected window</p>
            <p className="font-headline text-headline-sm text-light-on-surface tabular-nums">
              {fromDate ? formatDateDisplay(fromDate) : "Start"} → {endDate ? formatDateDisplay(endDate) : "All"}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Operational sheets ready for Excel download
            </p>
          </article>
        )}
      </section>

      {/* Bulk Upload Existing Student Data (Excel) */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Upload existing student data (Excel)
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Bulk import existing students, fees, class progress, and LLR/DL details directly into Admissions &amp; Course Tracking.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-xs">
            <button
              type="button"
              onClick={() => setShowFormatGuide((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-gutter-sm py-1.5 rounded border border-light-outline-variant font-label text-label-md text-light-on-surface hover:bg-light-surface-container transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {showFormatGuide ? "visibility_off" : "table_view"}
              </span>
              <span>{showFormatGuide ? "Hide format example" : "Show format example"}</span>
            </button>
            <a
              href="/api/reports/import-students"
              download
              className="inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded border border-light-primary text-light-primary bg-light-secondary-container/40 hover:bg-light-secondary-container font-label text-label-md transition-colors whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                download
              </span>
              <span>Download Sample Excel (.xlsx)</span>
            </a>
          </div>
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
      </section>
    </CrmShell>
  );
}
