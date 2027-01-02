"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CrmShell } from "@/components/CrmShell";
import { MonthlyAdmissionsCard } from "@/components/MonthlyAdmissionsCard";
import { StatusBadge } from "@/components/StatusBadge";
import { SessionUser } from "@/lib/auth/session";
import {
  Admission,
  AttendanceStatus,
  StaffAttendanceRecord,
  StaffMember,
  Vehicle,
  VehicleLog,
} from "@/types/crm";
import {
  ATTENDANCE_OPTIONS,
  calculateTimeDurationLabel,
  formatDateDisplay,
  formatINR,
  getInitials,
  normalizeAttendanceStatus,
} from "@/lib/format";

interface ManagerClientProps {
  user: SessionUser;
  today: string;
  vehicles: Vehicle[];
  initialLogs: VehicleLog[];
  initialAttendance: StaffAttendanceRecord[];
  staff: StaffMember[];
  admissions: Array<Admission & { studentName: string; registerNumber: string }>;
}

export function ManagerDashboardClient({
  user,
  today,
  vehicles: initialVehicles,
  initialLogs,
  initialAttendance,
  staff,
  admissions,
}: ManagerClientProps) {
  const [search, setSearch] = useState("");
  const [quickRunOpen, setQuickRunOpen] = useState(false);
  const [vehicles, setVehicles] = useState<Vehicle[]>(initialVehicles);
  const [logs, setLogs] = useState<VehicleLog[]>(initialLogs);
  const [attendance, setAttendance] = useState<StaffAttendanceRecord[]>(initialAttendance);

  const [selectedVehicleId, setSelectedVehicleId] = useState(initialVehicles[0]?.id || "");
  const [driverStaffId, setDriverStaffId] = useState(staff[1]?.id || staff[0]?.id || "");
  const [startOdo, setStartOdo] = useState(
    String(initialVehicles[0]?.currentOdometer ?? 0)
  );
  const [endOdo, setEndOdo] = useState(
    String((initialVehicles[0]?.currentOdometer ?? 0) + 45)
  );
  const [purpose] = useState("On-road training");
  const [runError, setRunError] = useState<string | null>(null);
  const [runToast, setRunToast] = useState<string | null>(null);

  const todayKm = logs
    .filter((l) => l.logDate === today)
    .reduce((sum, l) => sum + l.distanceKm, 0);
  const presentCount = attendance.filter((a) => {
    const status = normalizeAttendanceStatus(a.status);
    return status === "Present" || status === "Half day leave" || status === "Permission";
  }).length;
  const pendingBalance = admissions.reduce((sum, a) => sum + a.balance, 0);
  const pendingCount = admissions.filter((a) => a.balance > 0).length;

  function handleVehicleChange(id: string) {
    setSelectedVehicleId(id);
    const v = vehicles.find((item) => item.id === id);
    if (v) {
      setStartOdo(String(v.currentOdometer));
      setEndOdo(String(v.currentOdometer + 40));
    }
  }

  async function handleSaveRun(e: React.FormEvent) {
    e.preventDefault();
    setRunError(null);
    setRunToast(null);
    const res = await fetch("/api/vehicles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        vehicleId: selectedVehicleId,
        logDate: today,
        driverStaffId,
        startOdometer: Number(startOdo),
        endOdometer: Number(endOdo),
        purpose,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setRunError(data.error || "Unable to save vehicle log");
      return;
    }
    setLogs((prev) => [data.log, ...prev]);
    setVehicles((prev) =>
      prev.map((v) =>
        v.id === selectedVehicleId
          ? { ...v, currentOdometer: Math.max(v.currentOdometer, data.log.endOdometer) }
          : v
      )
    );
    setRunToast(`Logged ${data.log.distanceKm} km for ${data.log.registrationNumber}.`);
    setQuickRunOpen(false);
  }

  async function handleChangeAttendance(
    record: StaffAttendanceRecord,
    nextStatus: AttendanceStatus,
    nextCheckIn?: string,
    nextCheckOut?: string
  ) {
    const previousAttendance = attendance;
    const isWorking =
      nextStatus === "Present" ||
      nextStatus === "Half day leave" ||
      nextStatus === "Permission";
    setAttendance((prev) =>
      prev.map((a) => {
        if (a.staffId !== record.staffId) return a;
        const updatedIn =
          nextCheckIn !== undefined
            ? nextCheckIn
            : isWorking && !a.checkIn
              ? "08:30"
              : !isWorking && nextCheckOut === undefined
                ? ""
                : a.checkIn;
        const updatedOut =
          nextCheckOut !== undefined
            ? nextCheckOut
            : !isWorking && nextCheckIn === undefined
              ? ""
              : a.checkOut;
        return {
          ...a,
          status: nextStatus,
          checkIn: updatedIn,
          checkOut: updatedOut,
        };
      })
    );
    try {
      const res = await fetch("/api/staff", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "attendance",
          staffId: record.staffId,
          attendanceDate: today,
          status: nextStatus,
          checkIn: nextCheckIn,
          checkOut: nextCheckOut,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.attendance)) {
        setAttendance(
          data.attendance.filter(
            (a: StaffAttendanceRecord) => a.attendanceDate === today
          )
        );
      } else if (!res.ok) {
        setAttendance(previousAttendance);
      }
    } catch {
      setAttendance(previousAttendance);
    }
  }

  const q = search.trim().toLowerCase();
  const filteredVehicles = vehicles.filter(
    (v) =>
      !q ||
      v.registrationNumber.toLowerCase().includes(q) ||
      v.model.toLowerCase().includes(q) ||
      v.assignedTutorName.toLowerCase().includes(q)
  );
  const filteredAttendance = attendance.filter(
    (a) =>
      !q ||
      a.staffName.toLowerCase().includes(q) ||
      a.designation.toLowerCase().includes(q)
  );

  return (
    <CrmShell
      title="Manager dashboard"
      subtitle={`${formatDateDisplay(today)} · Fleet, staff & admissions`}
      user={user}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search vehicle or staff..."
      primaryActionLabel="Log vehicle run"
      onPrimaryAction={() => setQuickRunOpen(true)}
    >
      {/* Hero Welcome Banner */}
      <section className="rounded-md bg-gradient-to-r from-[#0B2E59] via-[#133C70] to-[#1B4F91] text-white p-gutter-lg shadow-sm flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-gutter-xs">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 border border-white/20 font-label text-label-sm text-white/90">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">location_on</span>
              {user.branch}
            </span>
            <span className="font-body text-body-sm text-white/75">
              {formatDateDisplay(today)}
            </span>
          </div>
          <h2 className="font-headline text-headline-md text-white">
            Operations overview · {user.fullName}
          </h2>
          <p className="font-body text-body-md text-white/80">
            Track fleet mileage, tutor attendance, monthly admissions &amp; pending balances.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <div className="rounded bg-white/10 border border-white/15 px-gutter-md py-gutter-sm">
            <p className="font-label text-label-sm text-white/75">Tutors present</p>
            <p className="font-headline text-headline-md text-white tabular-nums">{presentCount}/{staff.length}</p>
          </div>
          <div className="rounded bg-white/10 border border-white/15 px-gutter-md py-gutter-sm">
            <p className="font-label text-label-sm text-white/75">Today&apos;s fleet km</p>
            <p className="font-headline text-headline-md text-white tabular-nums">{todayKm} km</p>
          </div>
          <div className="rounded bg-white/10 border border-white/15 px-gutter-md py-gutter-sm">
            <p className="font-label text-label-sm text-white/75">Total fee due</p>
            <p className="font-headline text-headline-md text-white tabular-nums">{formatINR(pendingBalance)}</p>
          </div>
        </div>
      </section>

      {/* Quick-Action Cards */}
      <section aria-label="Quick actions" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <button
          type="button"
          onClick={() => setQuickRunOpen(true)}
          className="h-full text-left bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary shadow-sm hover:shadow-md hover:-translate-y-0.5 rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-state-change"
        >
          <span className="w-11 h-11 rounded-md bg-light-tertiary-container text-light-on-tertiary-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">speed</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-light-on-surface">Log vehicle run</p>
            <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              {todayKm} km today · {vehicles.filter((v) => v.status === "Active").length} active
            </p>
          </div>
        </button>

        <Link
          href="/vehicles?tab=tutors"
          className="h-full text-left bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary shadow-sm hover:shadow-md hover:-translate-y-0.5 rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-state-change"
        >
          <span className="w-11 h-11 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">how_to_reg</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              Tutors present ({presentCount}/{staff.length})
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Tutors &amp; attendance</p>
          </div>
        </Link>

        <Link
          href="/admissions"
          className="h-full text-left bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary shadow-sm hover:shadow-md hover:-translate-y-0.5 rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-state-change"
        >
          <span className="w-11 h-11 rounded-md bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">school</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              {admissions.length} admissions
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Monthly student summary</p>
          </div>
        </Link>

        <Link
          href="/admissions"
          className="h-full text-left bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary shadow-sm hover:shadow-md hover:-translate-y-0.5 rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-state-change"
        >
          <span className="w-11 h-11 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">payments</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              {formatINR(pendingBalance)} fee due
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              {pendingCount} pending balances
            </p>
          </div>
        </Link>
      </section>

      {runToast && (
        <div role="status" className="p-gutter-sm rounded bg-success-container text-on-success-container font-label text-label-md">
          {runToast}
        </div>
      )}

      {/* Inline Quick Vehicle Log */}
      {quickRunOpen && (
        <section className="bg-light-surface-container-lowest border border-light-primary rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Quick vehicle run
            </h2>
            <button
              type="button"
              onClick={() => setQuickRunOpen(false)}
              className="text-light-on-surface-variant hover:text-light-on-surface"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
            </button>
          </div>
          <form onSubmit={handleSaveRun} className="grid grid-cols-1 sm:grid-cols-5 gap-gutter-md items-end">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Vehicle</span>
              <select
                value={selectedVehicleId}
                onChange={(e) => handleVehicleChange(e.target.value)}
                className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-md text-light-on-surface"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.registrationNumber} · {v.model}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Tutor / driver</span>
              <select
                value={driverStaffId}
                onChange={(e) => setDriverStaffId(e.target.value)}
                className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md text-light-on-surface"
              >
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>{s.fullName}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Start odometer</span>
              <input
                type="number"
                required
                value={startOdo}
                onChange={(e) => setStartOdo(e.target.value)}
                className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-md text-light-on-surface tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">End odometer</span>
              <input
                type="number"
                required
                value={endOdo}
                onChange={(e) => setEndOdo(e.target.value)}
                className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-md text-light-on-surface tabular-nums"
              />
            </label>
            <button
              type="submit"
              className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container whitespace-nowrap"
            >
              Save run
            </button>
          </form>
          {runError && <p className="font-label text-label-md text-light-error">{runError}</p>}
        </section>
      )}

      {/* 2-Column Operational Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg items-start">
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
          <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">Vehicle usage summary</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">Fleet distance &amp; odometer status</p>
            </div>
            <Link href="/vehicles" className="font-label text-label-md text-light-primary hover:underline">
              Full logs
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <tbody className="divide-y divide-light-outline-variant">
                {filteredVehicles.map((v) => {
                  const vehicleKmToday = logs
                    .filter((l) => l.vehicleId === v.id && l.logDate === today)
                    .reduce((s, l) => s + l.distanceKm, 0);
                  return (
                    <tr key={v.id} className="hover:bg-light-surface-container-low">
                      <td className="px-gutter-lg py-gutter-md font-mono text-mono-md text-light-on-surface">
                        {v.registrationNumber} · {v.model}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface-variant">
                        {v.status === "In service" ? (
                          <StatusBadge label="In service" tone="warning" />
                        ) : (
                          v.assignedTutorName
                        )}
                      </td>
                      <td className="px-gutter-lg py-gutter-md font-mono text-mono-md text-light-on-surface text-right tabular-nums">
                        {vehicleKmToday} km
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
          <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">Staff attendance</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">Select attendance: Present, Leave, Half day leave, or Permission</p>
            </div>
            <Link href="/vehicles?tab=tutors" className="font-label text-label-md text-light-primary hover:underline">
              Tutors &amp; attendance
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-gutter-lg py-gutter-xs font-label text-label-sm text-light-on-surface-variant">Tutor</th>
                  <th className="px-gutter-md py-gutter-xs font-label text-label-sm text-light-on-surface-variant">In time</th>
                  <th className="px-gutter-md py-gutter-xs font-label text-label-sm text-light-on-surface-variant">Out time</th>
                  <th className="px-gutter-lg py-gutter-xs font-label text-label-sm text-light-on-surface-variant text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredAttendance.map((a) => {
                  const attStatus = normalizeAttendanceStatus(a.status);
                  const durationLabel = calculateTimeDurationLabel(a.checkIn, a.checkOut);
                  return (
                    <tr key={a.staffId} className="hover:bg-light-surface-container-low">
                      <td className="px-gutter-lg py-gutter-sm font-label text-label-lg text-light-on-surface">
                        <div className="flex items-center gap-gutter-sm">
                          <span className="w-8 h-8 rounded-full bg-light-secondary-container text-light-primary font-label text-label-sm flex items-center justify-center shrink-0">
                            {getInitials(a.staffName)}
                          </span>
                          <div>
                            <p className="font-label text-label-md text-light-on-surface">{a.staffName}</p>
                            <p className="font-body text-body-sm text-light-on-surface-variant">{a.designation}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <input
                          type="time"
                          aria-label={`In time for ${a.staffName}`}
                          value={a.checkIn || ""}
                          onChange={(e) =>
                            handleChangeAttendance(a, attStatus, e.target.value, a.checkOut || "")
                          }
                          className="rounded border border-light-outline-variant bg-light-surface-container-low px-2 py-1 font-mono text-mono-sm tabular-nums"
                        />
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="time"
                            aria-label={`Out time for ${a.staffName}`}
                            value={a.checkOut || ""}
                            onChange={(e) =>
                              handleChangeAttendance(a, attStatus, a.checkIn || "", e.target.value)
                            }
                            className="rounded border border-light-outline-variant bg-light-surface-container-low px-2 py-1 font-mono text-mono-sm tabular-nums"
                          />
                          {durationLabel && (
                            <span className="px-1.5 py-0.5 rounded bg-light-secondary-container text-light-primary font-mono text-[11px] tabular-nums">
                              {durationLabel}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-gutter-lg py-gutter-sm text-right">
                        <select
                          aria-label={`Attendance for ${a.staffName}`}
                          value={attStatus}
                          onChange={(e) =>
                            handleChangeAttendance(a, e.target.value as AttendanceStatus)
                          }
                          className={`rounded-md border border-light-outline-variant px-gutter-sm py-1 font-label text-label-sm focus:outline-none focus:ring-2 focus:ring-light-primary ${
                            attStatus === "Present"
                              ? "bg-success-container text-on-success-container"
                              : attStatus === "Half day leave"
                                ? "bg-light-secondary-container text-light-on-secondary-container"
                                : attStatus === "Permission"
                                  ? "bg-light-tertiary-container text-light-on-tertiary-container"
                                  : "bg-warning-container text-on-warning-container"
                          }`}
                        >
                          {ATTENDANCE_OPTIONS.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Monthly Admissions & Fee Overview */}
      <MonthlyAdmissionsCard
        admissions={admissions}
        today={today}
        actionHref="/admissions"
        actionLabel="Collect fees"
      />
    </CrmShell>
  );
}
