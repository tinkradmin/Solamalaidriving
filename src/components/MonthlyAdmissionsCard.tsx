"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/StatusBadge";
import { Admission } from "@/types/crm";
import {
  formatDateDisplay,
  formatINR,
  formatMobileDisplay,
  getInitials,
} from "@/lib/format";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export interface DashboardAdmissionItem extends Admission {
  studentName: string;
  registerNumber: string;
}

interface MonthlyAdmissionsCardProps {
  admissions: DashboardAdmissionItem[];
  today: string;
  actionHref?: string;
  actionLabel?: string;
}

export function MonthlyAdmissionsCard({
  admissions,
  today,
  actionHref = "/admissions",
  actionLabel = "View all admissions",
}: MonthlyAdmissionsCardProps) {
  const defaultYear = Number(today.slice(0, 4)) || new Date().getFullYear();
  const defaultMonthIndex = Math.min(
    11,
    Math.max(0, (Number(today.slice(5, 7)) || new Date().getMonth() + 1) - 1)
  );

  const [selectedYear, setSelectedYear] = useState<number>(defaultYear);
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number>(defaultMonthIndex);

  const yearOptions = useMemo(() => {
    const years = new Set<number>([defaultYear - 1, defaultYear, defaultYear + 1]);
    for (const adm of admissions) {
      const y = Number((adm.admissionDate || "").slice(0, 4));
      if (Number.isFinite(y) && y > 2000) years.add(y);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [admissions, defaultYear]);

  const monthCounts = useMemo(() => {
    const counts = Array<number>(12).fill(0);
    const yearPrefix = `${selectedYear}-`;
    for (const adm of admissions) {
      if (!(adm.admissionDate || "").startsWith(yearPrefix)) continue;
      const monthNum = Number(adm.admissionDate.slice(5, 7));
      if (monthNum >= 1 && monthNum <= 12) {
        counts[monthNum - 1] += 1;
      }
    }
    return counts;
  }, [admissions, selectedYear]);

  const maxMonthlyCount = Math.max(1, ...monthCounts);

  const monthKey = `${selectedYear}-${String(selectedMonthIdx + 1).padStart(2, "0")}`;
  const selectedMonthLabel = `${MONTH_NAMES[selectedMonthIdx]} ${selectedYear}`;

  const monthlyAdmissions = useMemo(
    () =>
      admissions
        .filter((adm) => (adm.admissionDate || "").startsWith(monthKey))
        .sort((a, b) => b.admissionDate.localeCompare(a.admissionDate)),
    [admissions, monthKey]
  );

  const totalPayable = monthlyAdmissions.reduce((sum, a) => sum + a.totalPayable, 0);
  const totalPaid = monthlyAdmissions.reduce((sum, a) => sum + a.amountPaid, 0);
  const totalBalance = monthlyAdmissions.reduce((sum, a) => sum + a.balance, 0);
  const collectionPct =
    totalPayable > 0 ? Math.min(100, Math.round((totalPaid / totalPayable) * 100)) : 0;

  return (
    <section
      aria-label="Monthly admissions"
      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-sm overflow-hidden"
    >
      {/* Gradient Header Bar */}
      <div className="bg-gradient-to-r from-[#0B2E59] via-[#123E75] to-[#1A4E91] text-white px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-sm">
          <span className="w-10 h-10 rounded-md bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              calendar_month
            </span>
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <h2 className="font-headline text-headline-sm text-white">
                Monthly admissions
              </h2>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/20 border border-white/25 text-white font-label text-label-sm tabular-nums">
                {monthlyAdmissions.length}{" "}
                {monthlyAdmissions.length === 1 ? "admission" : "admissions"}
              </span>
            </div>
            <p className="font-body text-body-sm text-white/80">
              {selectedMonthLabel} · Click any month bar or use the selector
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <label className="flex items-center gap-gutter-xs">
            <span className="font-label text-label-sm text-white/80">Month</span>
            <select
              aria-label="Select admission month"
              value={selectedMonthIdx}
              onChange={(e) => setSelectedMonthIdx(Number(e.target.value))}
              className="rounded border border-white/25 bg-white text-light-on-surface font-body text-body-sm py-1.5 shadow-sm"
            >
              {MONTH_NAMES.map((name, idx) => (
                <option key={name} value={idx}>
                  {name} {selectedYear}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-gutter-xs">
            <span className="font-label text-label-sm text-white/80">Year</span>
            <select
              aria-label="Select admission year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="rounded border border-white/25 bg-white text-light-on-surface font-mono text-mono-sm py-1.5 shadow-sm"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>

          <Link
            href={actionHref}
            className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded bg-white/15 hover:bg-white/25 border border-white/25 font-label text-label-sm text-white whitespace-nowrap transition-colors duration-state-change"
          >
            <span>{actionLabel}</span>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              arrow_forward
            </span>
          </Link>
        </div>
      </div>

      {/* 12-Month Interactive Pulse Bar Chart */}
      <div className="px-gutter-lg py-gutter-md bg-light-surface-container-low/70 border-b border-light-outline-variant">
        <div className="grid grid-cols-6 sm:grid-cols-12 gap-gutter-xs items-end">
          {MONTH_NAMES.map((name, idx) => {
            const count = monthCounts[idx];
            const isSelected = idx === selectedMonthIdx;
            const heightPct = count > 0 ? Math.max(22, Math.round((count / maxMonthlyCount) * 100)) : 8;
            return (
              <button
                key={name}
                type="button"
                onClick={() => setSelectedMonthIdx(idx)}
                title={`${name} ${selectedYear}: ${count} admission(s)`}
                className={`group flex flex-col items-center gap-1 rounded px-1 py-1.5 transition-colors duration-state-change ${
                  isSelected
                    ? "bg-white shadow-sm ring-1 ring-light-primary/30"
                    : "hover:bg-white/80"
                }`}
              >
                <span
                  className={`font-mono text-mono-sm tabular-nums ${
                    isSelected
                      ? "text-light-tertiary font-semibold"
                      : count > 0
                        ? "text-light-on-surface"
                        : "text-light-on-surface-variant/60"
                  }`}
                >
                  {count}
                </span>
                <div className="w-full h-10 flex items-end justify-center px-1">
                  <span
                    className={`w-full max-w-[22px] rounded-t transition-all duration-surface-enter ${
                      isSelected
                        ? "bg-light-tertiary"
                        : count > 0
                          ? "bg-light-primary/75 group-hover:bg-light-primary"
                          : "bg-light-outline-variant/60"
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
                <span
                  className={`font-label text-[11px] leading-none ${
                    isSelected
                      ? "text-light-primary font-semibold"
                      : "text-light-on-surface-variant"
                  }`}
                >
                  {name.slice(0, 3)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Monthly KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-sm p-gutter-md bg-light-surface-container-low/40 border-b border-light-outline-variant">
        <div className="rounded bg-white border border-light-outline-variant px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm">
          <div>
            <p className="font-label text-label-sm text-light-on-surface-variant">
              Admission count
            </p>
            <p className="font-headline text-headline-md text-light-primary tabular-nums">
              {monthlyAdmissions.length}
            </p>
          </div>
          <span className="w-9 h-9 rounded-md bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              school
            </span>
          </span>
        </div>

        <div className="rounded bg-white border border-light-outline-variant px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm">
          <div>
            <p className="font-label text-label-sm text-light-on-surface-variant">
              Total payable
            </p>
            <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
              {formatINR(totalPayable)}
            </p>
          </div>
          <span className="w-9 h-9 rounded-md bg-light-surface-container text-light-secondary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              receipt_long
            </span>
          </span>
        </div>

        <div className="rounded bg-white border border-light-outline-variant px-gutter-md py-gutter-sm flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between gap-gutter-sm">
            <div>
              <p className="font-label text-label-sm text-light-on-surface-variant">
                Fee collected ({collectionPct}%)
              </p>
              <p className="font-headline text-headline-md text-success tabular-nums">
                {formatINR(totalPaid)}
              </p>
            </div>
            <span className="w-9 h-9 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                payments
              </span>
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-light-surface-container overflow-hidden">
            <div
              className="h-full rounded-full bg-success transition-all duration-surface-enter"
              style={{ width: `${collectionPct}%` }}
            />
          </div>
        </div>

        <div className="rounded bg-white border border-light-outline-variant px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm">
          <div>
            <p className="font-label text-label-sm text-light-on-surface-variant">
              Pending balance
            </p>
            <p className="font-headline text-headline-md text-warning tabular-nums">
              {formatINR(totalBalance)}
            </p>
          </div>
          <span className="w-9 h-9 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              account_balance_wallet
            </span>
          </span>
        </div>
      </div>

      {/* Monthly Admissions Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
            <tr>
              <th className="px-gutter-lg py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                Student &amp; reg. no.
              </th>
              <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                Course
              </th>
              <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                Admission date
              </th>
              <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                Paid / Payable
              </th>
              <th className="px-gutter-lg py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right">
                Balance
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant">
            {monthlyAdmissions.map((adm) => (
              <tr
                key={adm.id}
                className="hover:bg-light-surface-container-low/70 transition-colors duration-state-change"
              >
                <td className="px-gutter-lg py-gutter-sm">
                  <div className="flex items-center gap-gutter-sm">
                    <span className="w-8 h-8 rounded-full bg-light-secondary-container text-light-primary font-label text-label-sm flex items-center justify-center shrink-0">
                      {getInitials(adm.studentName)}
                    </span>
                    <div>
                      <p className="font-label text-label-lg text-light-on-surface">
                        {adm.studentName || "Student"}
                      </p>
                      <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                        {formatMobileDisplay(adm.registerNumber)}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-gutter-md py-gutter-sm">
                  <span className="inline-flex items-center px-2 py-0.5 rounded bg-light-surface-container text-light-on-surface font-body text-body-sm">
                    {adm.courseName}
                  </span>
                </td>
                <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant tabular-nums">
                  {formatDateDisplay(adm.admissionDate)}
                </td>
                <td className="px-gutter-md py-gutter-sm font-body text-body-md tabular-nums">
                  <span className="font-medium text-light-on-surface">
                    {formatINR(adm.amountPaid)}
                  </span>{" "}
                  <span className="text-light-on-surface-variant">
                    / {formatINR(adm.totalPayable)}
                  </span>
                </td>
                <td className="px-gutter-lg py-gutter-sm text-right">
                  <StatusBadge
                    label={adm.balance === 0 ? "Paid" : `${formatINR(adm.balance)} due`}
                    tone={adm.balance === 0 ? "success" : "warning"}
                  />
                </td>
              </tr>
            ))}
            {monthlyAdmissions.length === 0 && (
              <tr>
                <td colSpan={5} className="px-gutter-lg py-gutter-xl text-center">
                  <div className="flex flex-col items-center gap-gutter-xs text-light-on-surface-variant">
                    <span
                      className="material-symbols-outlined text-[28px] opacity-60"
                      aria-hidden="true"
                    >
                      event_busy
                    </span>
                    <p className="font-body text-body-md">
                      No admissions recorded in {selectedMonthLabel}.
                    </p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
