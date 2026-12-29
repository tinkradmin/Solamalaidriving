"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CrmShell } from "@/components/CrmShell";
import {
  DashboardAdmissionItem,
  MonthlyAdmissionsCard,
} from "@/components/MonthlyAdmissionsCard";
import { StatusBadge } from "@/components/StatusBadge";
import { SessionUser } from "@/lib/auth/session";
import { ClassBooking, CoursePackage, FollowUp } from "@/types/crm";
import {
  formatDateDisplay,
  formatINR,
  formatMobileDisplay,
  getInitials,
} from "@/lib/format";

interface DashboardProps {
  user: SessionUser;
  today: string;
  kpis: {
    openEnquiriesCount: number;
    dueFollowUpsCount: number;
    overdueCount: number;
    dueTodayCount: number;
    todayNewEnquiriesCount: number;
    todayScheduledFollowUpsCount: number;
    completedFollowUpsCount: number;
    convertedEnquiriesCount: number;
    unconvertedEnquiriesCount: number;
    totalAdmissions: number;
    activeStudents: number;
    todayClassesCount: number;
    theoryCount: number;
    simCount: number;
    onroadCount: number;
    totalCollected: number;
    totalPendingBalance: number;
  };
  admissions: DashboardAdmissionItem[];
  courses: CoursePackage[];
  initialBookings: ClassBooking[];
  initialFollowUps: FollowUp[];
}

export function AdminDashboardClient({
  user,
  today,
  kpis,
  admissions,
  courses,
  initialBookings,
  initialFollowUps,
}: DashboardProps) {
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState<"all" | "theory" | "simulator" | "onroad">("all");
  const [followUps, setFollowUps] = useState<FollowUp[]>(initialFollowUps);
  const [duePopupOpen, setDuePopupOpen] = useState(() =>
    initialFollowUps.some((f) => f.status === "Due Today" || f.status === "Overdue")
  );
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});
  const [completedCountDelta, setCompletedCountDelta] = useState(0);
  const [todayNewDelta, setTodayNewDelta] = useState(0);
  const [quickOpen, setQuickOpen] = useState(false);
  const [qaName, setQaName] = useState("");
  const [qaMobile, setQaMobile] = useState("");
  const [qaCourse, setQaCourse] = useState(courses[0]?.name || "Basic");
  const [qaToast, setQaToast] = useState<string | null>(null);
  const [qaError, setQaError] = useState<string | null>(null);

  const filteredBookings = initialBookings.filter((b) => {
    const matchesType = classFilter === "all" || b.classType === classFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      b.studentName.toLowerCase().includes(q) ||
      b.registerNumber.includes(q) ||
      b.tutorName.toLowerCase().includes(q);
    return matchesType && matchesSearch;
  });

  async function handleQuickEnquiry(e: React.FormEvent) {
    e.preventDefault();
    setQaError(null);
    setQaToast(null);
    const res = await fetch("/api/enquiries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prospectName: qaName,
        mobile: qaMobile,
        courseInterest: qaCourse,
        source: "Walk-in",
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setQaError(data.error || "Unable to save enquiry");
      return;
    }
    setQaToast(
      data.duplicateWarning
        ? "Enquiry saved (warning: mobile already existed in enquiries)."
        : "Saved enquiry to prospect pipeline."
    );
    if (Array.isArray(data.followUps)) {
      setFollowUps((prev) => [...data.followUps, ...prev]);
    }
    setTodayNewDelta((c) => c + 1);
    setQaName("");
    setQaMobile("");
  }

  async function handleMarkContacted(fuId: string) {
    const responseNotes = (noteInputs[fuId] || "").trim();
    const res = await fetch("/api/enquiries", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "complete_followup",
        followUpId: fuId,
        responseNotes,
      }),
    });
    if (res.ok) {
      setFollowUps((prev) =>
        prev.map((f) =>
          f.id === fuId
            ? {
                ...f,
                status: "Completed",
                responseNotes: responseNotes || f.responseNotes,
                notes: responseNotes || f.notes,
              }
            : f
        )
      );
      setCompletedCountDelta((c) => c + 1);
    }
  }

  const dueOrOverdueAlerts = followUps.filter(
    (f) => f.status === "Due Today" || f.status === "Overdue"
  );

  return (
    <CrmShell
      title="Admin dashboard"
      subtitle={`${formatDateDisplay(today)} · Daily operations summary`}
      user={user}
      searchValue={search}
      onSearchChange={setSearch}
      dueEnquiryCount={dueOrOverdueAlerts.length}
    >
      {/* Follow-up Due / Overdue Pop-up Notification */}
      {duePopupOpen && dueOrOverdueAlerts.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="due-followup-popup-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-gutter-md"
        >
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <header className="px-gutter-lg py-gutter-md bg-warning-container/40 border-b border-light-outline-variant flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-warning text-[24px]" aria-hidden="true">
                  notifications_active
                </span>
                <div>
                  <h2 id="due-followup-popup-title" className="font-headline text-headline-sm text-light-on-surface">
                    Follow-up reminder alert ({dueOrOverdueAlerts.length})
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Yellow = Due today · Red = Overdue beyond scheduled date
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDuePopupOpen(false)}
                aria-label="Close reminder popup"
                className="w-8 h-8 rounded flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </header>

            <div className="p-gutter-lg overflow-y-auto flex flex-col gap-gutter-sm">
              {dueOrOverdueAlerts.slice(0, 8).map((fu) => {
                const isOverdue = fu.status === "Overdue";
                return (
                  <div
                    key={fu.id}
                    className={`rounded-md p-gutter-md border flex flex-col gap-gutter-xs ${
                      isOverdue
                        ? "border-red-400 bg-red-50/70"
                        : "border-amber-400 bg-amber-50/70"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
                      <div>
                        <p className="font-headline text-label-lg text-light-on-surface">
                          {fu.prospectName} ·{" "}
                          <span className="font-mono text-mono-sm text-light-primary">
                            {formatMobileDisplay(fu.mobile)}
                          </span>
                        </p>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {fu.templateName} · Package: {fu.courseInterest} · Scheduled:{" "}
                          {formatDateDisplay(fu.dueDate)}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full font-label text-label-sm ${
                          isOverdue
                            ? "bg-red-100 text-red-800 border border-red-300"
                            : "bg-amber-100 text-amber-900 border border-amber-300"
                        }`}
                      >
                        {fu.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-gutter-xs mt-1">
                      <input
                        type="text"
                        value={noteInputs[fu.id] ?? ""}
                        onChange={(e) =>
                          setNoteInputs((prev) => ({ ...prev, [fu.id]: e.target.value }))
                        }
                        placeholder="Customer response notes..."
                        className="flex-1 min-w-[200px] rounded border border-light-outline-variant bg-white font-body text-body-sm px-2.5 py-1.5"
                      />
                      <button
                        type="button"
                        onClick={() => handleMarkContacted(fu.id)}
                        className="px-gutter-sm py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container whitespace-nowrap"
                      >
                        Complete follow-up
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <footer className="px-gutter-lg py-gutter-md border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm bg-light-surface-container-low">
              <Link
                href="/enquiries"
                className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container"
              >
                Open Enquiry Pipeline
              </Link>
              <button
                type="button"
                onClick={() => setDuePopupOpen(false)}
                className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md text-light-on-surface hover:bg-light-surface-container"
              >
                Dismiss
              </button>
            </footer>
          </div>
        </div>
      )}

      {/* Banner when due follow-ups exist & popup was dismissed */}
      {!duePopupOpen && dueOrOverdueAlerts.length > 0 && (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
          <p className="font-label text-label-md text-amber-900">
            {dueOrOverdueAlerts.length} enquiry follow-up(s) due today or overdue.
          </p>
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => setDuePopupOpen(true)}
              className="font-label text-label-sm text-light-primary hover:underline"
            >
              Show reminder popup
            </button>
            <Link href="/enquiries" className="font-label text-label-sm text-light-primary hover:underline">
              Open pipeline
            </Link>
          </div>
        </div>
      )}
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
            Welcome back, {user.fullName}
          </h2>
          <p className="font-body text-body-md text-white/80">
            Live overview of enquiries, monthly admissions, driving classes &amp; fee collections.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <div className="rounded bg-white/10 border border-white/15 px-gutter-md py-gutter-sm">
            <p className="font-label text-label-sm text-white/75">Today&apos;s classes</p>
            <p className="font-headline text-headline-md text-white tabular-nums">{kpis.todayClassesCount}</p>
          </div>
          <div className="rounded bg-white/10 border border-white/15 px-gutter-md py-gutter-sm">
            <p className="font-label text-label-sm text-white/75">Follow-ups due</p>
            <p className="font-headline text-headline-md text-white tabular-nums">{dueOrOverdueAlerts.length}</p>
          </div>
          <div className="rounded bg-white/10 border border-white/15 px-gutter-md py-gutter-sm">
            <p className="font-label text-label-sm text-white/75">Fee collected</p>
            <p className="font-headline text-headline-md text-white tabular-nums">{formatINR(kpis.totalCollected)}</p>
          </div>
        </div>
      </section>

      {/* Quick-Action Cards Strip */}
      <section aria-label="Quick actions" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <button
          type="button"
          onClick={() => setQuickOpen(true)}
          className="h-full text-left bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary shadow-sm hover:shadow-md hover:-translate-y-0.5 rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-state-change"
        >
          <span className="w-11 h-11 rounded-md bg-light-tertiary-container text-light-on-tertiary-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">person_add</span>
          </span>
          <div className="min-w-0">
            <p className="font-headline text-label-lg text-light-on-surface">Add enquiry</p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Log walk-in or phone lead</p>
          </div>
        </button>

        <Link
          href="/admissions"
          className="h-full text-left bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary shadow-sm hover:shadow-md hover:-translate-y-0.5 rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-state-change"
        >
          <span className="w-11 h-11 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">payments</span>
          </span>
          <div className="min-w-0">
            <p className="font-headline text-label-lg text-light-on-surface">Collect fee</p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Record UPI or cash receipt</p>
          </div>
        </Link>

        <Link
          href="/classes"
          className="h-full text-left bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary shadow-sm hover:shadow-md hover:-translate-y-0.5 rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-state-change"
        >
          <span className="w-11 h-11 rounded-md bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">event_available</span>
          </span>
          <div className="min-w-0">
            <p className="font-headline text-label-lg text-light-on-surface">Schedule Class</p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Assign tutor &amp; car</p>
          </div>
        </Link>

        <Link
          href="/vehicles"
          className="h-full text-left bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary shadow-sm hover:shadow-md hover:-translate-y-0.5 rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-state-change"
        >
          <span className="w-11 h-11 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">speed</span>
          </span>
          <div className="min-w-0">
            <p className="font-headline text-label-lg text-light-on-surface">Log vehicle km</p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Update daily odometer</p>
          </div>
        </Link>
      </section>

      {/* Inline Quick Enquiry Panel */}
      {quickOpen && (
        <section className="bg-light-surface-container-lowest border border-light-primary rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                Quick add enquiry
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Save a walk-in or phone enquiry directly into the CRM pipeline.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setQuickOpen(false)}
              aria-label="Close quick action"
              className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:bg-light-surface-container"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
            </button>
          </div>

          <form onSubmit={handleQuickEnquiry} className="grid grid-cols-1 sm:grid-cols-4 gap-gutter-md items-end">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Prospect name</span>
              <input
                type="text"
                required
                value={qaName}
                onChange={(e) => setQaName(e.target.value)}
                placeholder="e.g. Karthik Subramanian"
                className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md text-light-on-surface"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Mobile number</span>
              <input
                type="tel"
                required
                value={qaMobile}
                onChange={(e) => setQaMobile(e.target.value)}
                placeholder="10-digit mobile"
                className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-md text-light-on-surface"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Course package</span>
              <select
                value={qaCourse}
                onChange={(e) => setQaCourse(e.target.value)}
                className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md text-light-on-surface"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container whitespace-nowrap"
            >
              Save enquiry
            </button>
          </form>
          {qaError && <p className="font-label text-label-md text-light-error">{qaError}</p>}
          {qaToast && <p className="font-label text-label-md text-success">{qaToast}</p>}
        </section>
      )}

      {/* Enquiry Pipeline & Follow-up Overview (6 Required Metrics) */}
      <section aria-label="Enquiry follow-up overview" className="flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-headline-sm text-light-on-surface">
            Enquiry &amp; automated follow-up overview
          </h2>
          <Link href="/enquiries" className="font-label text-label-md text-light-primary hover:underline">
            View 4-stage pipeline →
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-gutter-md items-stretch">
          <Link
            href="/enquiries"
            className="h-full bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary rounded-md p-gutter-md flex flex-col justify-between gap-gutter-xs"
          >
            <span className="font-label text-label-sm text-light-on-surface-variant">Today&apos;s new enquiries</span>
            <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
              {kpis.todayNewEnquiriesCount + todayNewDelta}
            </p>
            <span className="font-body text-body-sm text-light-on-surface-variant">Logged today</span>
          </Link>

          <Link
            href="/enquiries"
            className="h-full bg-amber-50/70 border border-amber-300 hover:border-amber-500 rounded-md p-gutter-md flex flex-col justify-between gap-gutter-xs"
          >
            <span className="font-label text-label-sm text-amber-900">Today&apos;s scheduled follow-ups</span>
            <p className="font-headline text-headline-lg text-amber-900 tabular-nums">
              {followUps.filter((f) => f.status === "Due Today").length}
            </p>
            <span className="font-body text-body-sm text-amber-800">Yellow · Due today</span>
          </Link>

          <Link
            href="/enquiries"
            className="h-full bg-red-50/70 border border-red-300 hover:border-red-500 rounded-md p-gutter-md flex flex-col justify-between gap-gutter-xs"
          >
            <span className="font-label text-label-sm text-red-900">Overdue follow-ups</span>
            <p className="font-headline text-headline-lg text-red-900 tabular-nums">
              {followUps.filter((f) => f.status === "Overdue").length}
            </p>
            <span className="font-body text-body-sm text-red-800">Red · Action needed</span>
          </Link>

          <Link
            href="/enquiries"
            className="h-full bg-emerald-50/70 border border-emerald-300 hover:border-emerald-500 rounded-md p-gutter-md flex flex-col justify-between gap-gutter-xs"
          >
            <span className="font-label text-label-sm text-emerald-900">Completed follow-ups</span>
            <p className="font-headline text-headline-lg text-emerald-900 tabular-nums">
              {kpis.completedFollowUpsCount + completedCountDelta}
            </p>
            <span className="font-body text-body-sm text-emerald-800">Green · Completed</span>
          </Link>

          <Link
            href="/enquiries"
            className="h-full bg-emerald-50/70 border border-emerald-300 hover:border-emerald-500 rounded-md p-gutter-md flex flex-col justify-between gap-gutter-xs"
          >
            <span className="font-label text-label-sm text-emerald-900">Converted enquiries</span>
            <p className="font-headline text-headline-lg text-emerald-900 tabular-nums">
              {kpis.convertedEnquiriesCount}
            </p>
            <span className="font-body text-body-sm text-emerald-800">Confirmed admissions</span>
          </Link>

          <Link
            href="/enquiries"
            className="h-full bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary rounded-md p-gutter-md flex flex-col justify-between gap-gutter-xs"
          >
            <span className="font-label text-label-sm text-light-on-surface-variant">Unconverted enquiries</span>
            <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
              {kpis.unconvertedEnquiriesCount}
            </p>
            <span className="font-body text-body-sm text-light-on-surface-variant">4 attempts / closed</span>
          </Link>
        </div>
      </section>

      {/* KPI Summary Row */}
      <section aria-label="Key operational metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant border-t-4 border-t-light-primary rounded-md p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <p className="font-label text-label-md text-light-on-surface-variant">Open enquiries</p>
            <StatusBadge label={`${kpis.dueFollowUpsCount} due`} tone="warning" />
          </div>
          <h2 className="font-headline text-headline-lg text-light-on-surface tabular-nums">
            {kpis.openEnquiriesCount}
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {kpis.dueTodayCount} due today · {kpis.overdueCount} overdue
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant border-t-4 border-t-success rounded-md p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <p className="font-label text-label-md text-light-on-surface-variant">Admissions</p>
            <StatusBadge label="Active batch" tone="success" />
          </div>
          <h2 className="font-headline text-headline-lg text-light-on-surface tabular-nums">
            {kpis.totalAdmissions}
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {kpis.activeStudents} active students
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant border-t-4 border-t-light-secondary rounded-md p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <p className="font-label text-label-md text-light-on-surface-variant">Today&apos;s classes</p>
            <StatusBadge label="19-session" tone="info" />
          </div>
          <h2 className="font-headline text-headline-lg text-light-on-surface tabular-nums">
            {kpis.todayClassesCount}
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {kpis.theoryCount} theory · {kpis.simCount} sim · {kpis.onroadCount} road
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant border-t-4 border-t-light-tertiary rounded-md p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <p className="font-label text-label-md text-light-on-surface-variant">Fee collections</p>
            <StatusBadge label="Collected" tone="success" />
          </div>
          <h2 className="font-headline text-headline-lg text-light-on-surface tabular-nums">
            {formatINR(kpis.totalCollected)}
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {formatINR(kpis.totalPendingBalance)} pending balance
          </p>
        </article>
      </section>

      {/* Monthly Admission Count & Data */}
      <MonthlyAdmissionsCard admissions={admissions} today={today} />

      {/* Primary Operational Grid: Class Schedule + Pending Follow-ups */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <section className="lg:col-span-8 bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
          <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                Today&apos;s class schedule
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {formatDateDisplay(today)} · Filter by theory, simulator or on-road
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-gutter-xs" role="tablist" aria-label="Filter class type">
              {(
                [
                  { id: "all", label: `All (${initialBookings.length})` },
                  { id: "theory", label: "Theory" },
                  { id: "simulator", label: "Simulator" },
                  { id: "onroad", label: "On-road" },
                ] as const
              ).map((tab) => {
                const active = classFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setClassFilter(tab.id)}
                    className={`px-gutter-sm py-gutter-xs rounded font-label text-label-md transition-colors duration-state-change ${
                      active
                        ? "bg-light-primary text-light-on-primary"
                        : "text-light-on-surface-variant hover:bg-light-surface-container"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Time slot</th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Student &amp; reg. no.</th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Session</th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Tutor &amp; car</th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredBookings.map((b) => (
                  <tr key={b.id} className="hover:bg-light-surface-container-low transition-colors duration-state-change">
                    <td className="px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface tabular-nums whitespace-nowrap">
                      {b.timeSlot}
                    </td>
                    <td className="px-gutter-md py-gutter-sm">
                      <div className="flex items-center gap-gutter-sm">
                        <span className="w-8 h-8 rounded-full bg-light-secondary-container text-light-primary font-label text-label-sm flex items-center justify-center shrink-0">
                          {getInitials(b.studentName)}
                        </span>
                        <div>
                          <p className="font-label text-label-lg text-light-on-surface">{b.studentName}</p>
                          <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                            {formatMobileDisplay(b.registerNumber)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface whitespace-nowrap capitalize">
                      {b.classType} {String(b.sessionNumber).padStart(2, "0")}/{String(b.totalSessionsForType).padStart(2, "0")}
                    </td>
                    <td className="px-gutter-md py-gutter-sm">
                      <p className="font-body text-body-md text-light-on-surface">{b.tutorName}</p>
                      <p className="font-mono text-mono-sm text-light-on-surface-variant">{b.vehicleLabel}</p>
                    </td>
                    <td className="px-gutter-md py-gutter-sm">
                      <StatusBadge
                        label={b.status}
                        tone={
                          b.status === "Completed"
                            ? "success"
                            : b.status === "Rescheduled"
                              ? "warning"
                              : b.status === "Cancelled"
                                ? "error"
                                : "info"
                        }
                      />
                    </td>
                  </tr>
                ))}
                {filteredBookings.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-gutter-md py-gutter-lg text-center font-body text-body-md text-light-on-surface-variant">
                      No classes match your filter. <Link href="/classes" className="text-light-primary font-label hover:underline">Schedule Class</Link>.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right 4 Cols: Pending Follow-ups */}
        <section className="lg:col-span-4 flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Pending follow-ups
            </h2>
            <Link
              href="/enquiries"
              className="shrink-0 whitespace-nowrap font-label text-label-md text-light-primary hover:underline"
            >
              View all ({followUps.filter((f) => f.status !== "Completed" && f.status !== "Stopped").length})
            </Link>
          </div>

          {followUps.slice(0, 6).map((fu) => (
            <article
              key={fu.id}
              className={`border rounded-md p-gutter-md flex flex-col gap-gutter-sm ${
                fu.status === "Completed"
                  ? "border-emerald-300 bg-emerald-50/60"
                  : fu.status === "Overdue"
                    ? "border-red-300 bg-red-50/60"
                    : fu.status === "Due Today"
                      ? "border-amber-300 bg-amber-50/60"
                      : "bg-light-surface-container-lowest border-light-outline-variant"
              }`}
            >
              <header className="flex items-start justify-between gap-gutter-sm">
                <div>
                  <h3 className="font-headline text-label-lg text-light-on-surface">
                    {fu.prospectName}
                  </h3>
                  <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                    {formatMobileDisplay(fu.mobile)} · {fu.courseInterest}
                  </p>
                </div>
                <StatusBadge
                  label={fu.status}
                  tone={
                    fu.status === "Completed"
                      ? "success"
                      : fu.status === "Overdue"
                        ? "error"
                        : fu.status === "Due Today"
                          ? "warning"
                          : "info"
                  }
                />
              </header>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {fu.notes}
              </p>
              {fu.status !== "Completed" && (
                <input
                  type="text"
                  value={noteInputs[fu.id] ?? ""}
                  onChange={(e) =>
                    setNoteInputs((prev) => ({ ...prev, [fu.id]: e.target.value }))
                  }
                  placeholder="Enter customer response notes..."
                  className="rounded border border-light-outline-variant bg-white font-body text-body-sm px-2.5 py-1.5"
                />
              )}
              <footer className="flex items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant">
                <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                  Due: {formatDateDisplay(fu.dueDate)} · {fu.templateName}
                </span>
                <button
                  type="button"
                  disabled={fu.status === "Completed"}
                  onClick={() => handleMarkContacted(fu.id)}
                  className="shrink-0 whitespace-nowrap px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container disabled:opacity-50 transition-colors duration-state-change"
                >
                  {fu.status === "Completed" ? "Done" : "Mark completed"}
                </button>
              </footer>
            </article>
          ))}
        </section>
      </div>
    </CrmShell>
  );
}
