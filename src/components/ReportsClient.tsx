"use client";

import React, { useMemo, useState } from "react";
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
  admissions,
  payments,
  bookings,
  vehicles,
  vehicleLogs,
  tutors,
  attendance,
  finance,
}: ReportsClientProps) {
  const [fromDate, setFromDate] = useState(monthStart);
  const [endDate, setEndDate] = useState(today);
  const [scope, setScope] = useState<ReportScope>("all");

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
              <option value="all">Full CRM Report (All Sheets)</option>
              <option value="admissions">Admissions &amp; Fee Payments</option>
              <option value="classes">Classes &amp; Course Progress</option>
              <option value="vehicles">Vehicles &amp; Running Logs</option>
              <option value="tutors">Tutors &amp; Attendance</option>
              {user.role === "admin" && (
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

        {user.role === "admin" ? (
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
    </CrmShell>
  );
}
