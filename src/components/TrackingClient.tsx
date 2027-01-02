"use client";

import React, { useEffect, useState } from "react";
import { CrmShell } from "@/components/CrmShell";
import { CameraPhotoPicker, UploadedFileState } from "@/components/CameraPhotoPicker";
import { StatusBadge } from "@/components/StatusBadge";
import { SessionUser } from "@/lib/auth/session";
import {
  CourseProgress,
  DlStatus,
  LlrStatus,
  StudentDocument,
} from "@/types/crm";
import {
  formatDateDisplay,
  formatMobileDisplay,
  getInitials,
} from "@/lib/format";

interface TrackingClientProps {
  user: SessionUser;
  today: string;
  initialProgress: CourseProgress[];
  initialDocuments: StudentDocument[];
}

export function TrackingClient({
  user,
  today,
  initialProgress,
  initialDocuments,
}: TrackingClientProps) {
  const [progressList, setProgressList] = useState<CourseProgress[]>(initialProgress);
  const [documents, setDocuments] = useState<StudentDocument[]>(initialDocuments);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "ready" | "llr_pending" | "dl">("all");
  const [selectedStudentId, setSelectedStudentId] = useState(
    initialProgress[0]?.studentId || ""
  );
  const [detailOpen, setDetailOpen] = useState(false);

  const selected =
    progressList.find((p) => p.studentId === selectedStudentId) ||
    progressList[0];

  const [llrStatus, setLlrStatus] = useState<LlrStatus>(
    selected?.llrStatus || "Not Applied"
  );
  const [llrNumber, setLlrNumber] = useState(selected?.llrNumber || "");
  const [llrExpiryDate, setLlrExpiryDate] = useState(selected?.llrExpiryDate || "");
  const [dlStatus, setDlStatus] = useState<DlStatus>(
    selected?.dlStatus || "Not Eligible"
  );
  const [dlNumber, setDlNumber] = useState(selected?.dlNumber || "");
  const [dlScheduledDate, setDlScheduledDate] = useState(
    selected?.dlScheduledDate || selected?.dlDate || ""
  );
  const [dlDate, setDlDate] = useState(selected?.dlDate || "");
  const [uploadDocType, setUploadDocType] = useState<"llr" | "dl">("llr");
  const [uploadFile, setUploadFile] = useState<UploadedFileState | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [pageToast, setPageToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingTracking, setSavingTracking] = useState(false);

  useEffect(() => {
    if (!detailOpen) return;
    function onKeyDown(ev: KeyboardEvent) {
      if (ev.key === "Escape" && !savingTracking) {
        setDetailOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [detailOpen, savingTracking]);

  function handleSelectRow(p: CourseProgress) {
    setSelectedStudentId(p.studentId);
    setLlrStatus(p.llrStatus);
    setLlrNumber(p.llrNumber);
    setLlrExpiryDate(p.llrExpiryDate || "");
    setDlStatus(p.dlStatus);
    setDlNumber(p.dlNumber);
    setDlScheduledDate(p.dlScheduledDate || p.dlDate || "");
    setDlDate(p.dlDate || "");
    setUploadFile(null);
    setToast(null);
    setError(null);
    setDetailOpen(true);
  }

  async function handleSaveTracking(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setToast(null);
    setPageToast(null);
    setError(null);
    setSavingTracking(true);

    try {
      const res = await fetch("/api/tracking", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: selected.studentId,
          llrStatus,
          llrNumber,
          llrExpiryDate,
          dlStatus,
          dlNumber,
          dlScheduledDate,
          dlDate,
          document: uploadFile
            ? {
                documentType: uploadDocType,
                fileName: uploadFile.fileName,
                fileType: uploadFile.fileType,
                base64Content: uploadFile.base64Content,
              }
            : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update tracking");
        return;
      }

      setProgressList((prev) =>
        prev.map((p) => (p.studentId === selected.studentId ? data.progress : p))
      );
      if (data.document) {
        setDocuments((prev) => [data.document, ...prev]);
      }
      setUploadFile(null);
      setToast("LLR & Driving Licence tracking updated.");
      setPageToast(`Updated course & licence tracking for ${selected.studentName}.`);
    } finally {
      setSavingTracking(false);
    }
  }

  const readyCount = progressList.filter(
    (p) =>
      p.theoryCompleted + p.simulatorCompleted + p.onroadCompleted >=
      p.theoryRequired + p.simulatorRequired + p.onroadRequired
  ).length;
  const llrPendingCount = progressList.filter(
    (p) => p.llrStatus !== "LLR Issued"
  ).length;
  const dlCount = progressList.filter(
    (p) => p.dlStatus !== "Not Eligible"
  ).length;

  // Aggregate progress & pipeline stats for overview widgets
  const totalTheoryDone = progressList.reduce((acc, p) => acc + p.theoryCompleted, 0);
  const totalTheoryReq = progressList.reduce((acc, p) => acc + p.theoryRequired, 0);
  const totalSimDone = progressList.reduce((acc, p) => acc + p.simulatorCompleted, 0);
  const totalSimReq = progressList.reduce((acc, p) => acc + p.simulatorRequired, 0);
  const totalOnroadDone = progressList.reduce((acc, p) => acc + p.onroadCompleted, 0);
  const totalOnroadReq = progressList.reduce((acc, p) => acc + p.onroadRequired, 0);

  const llrNotAppliedCount = progressList.filter((p) => p.llrStatus === "Not Applied").length;
  const llrAppliedCount = progressList.filter((p) => p.llrStatus === "Applied").length;
  const llrIssuedCount = progressList.filter((p) => p.llrStatus === "LLR Issued").length;

  const dlNotEligibleCount = progressList.filter((p) => p.dlStatus === "Not Eligible").length;
  const dlAppliedCount = progressList.filter((p) => p.dlStatus === "Applied").length;
  const dlScheduledCount = progressList.filter((p) => p.dlStatus === "DL Test Scheduled").length;
  const dlIssuedCount = progressList.filter((p) => p.dlStatus === "DL Issued").length;

  const filtered = progressList.filter((p) => {
    const q = search.trim().toLowerCase();
    const matchesQ =
      !q ||
      p.studentName.toLowerCase().includes(q) ||
      p.registerNumber.includes(q);
    if (!matchesQ) return false;
    const totalReq = p.theoryRequired + p.simulatorRequired + p.onroadRequired;
    const totalDone = p.theoryCompleted + p.simulatorCompleted + p.onroadCompleted;
    if (filter === "ready") return totalDone >= totalReq;
    if (filter === "llr_pending") return p.llrStatus !== "LLR Issued";
    if (filter === "dl") return p.dlStatus !== "Not Eligible";
    return true;
  });

  const selectedDocs = selected
    ? documents.filter((d) => d.studentId === selected.studentId)
    : [];

  return (
    <CrmShell
      title="Course tracking & licences"
      subtitle={`${formatDateDisplay(today)} · 3/6/10 progress, LLR & DL status`}
      user={user}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search register no. or name..."
    >
      {/* Quick-Action Filter Cards */}
      <section aria-label="Quick actions" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <button
          type="button"
          onClick={() => setFilter("all")}
          style={{ animationDelay: "0ms" }}
          className={`group animate-fade-slide-up h-full text-left bg-light-surface-container-lowest shadow-sm hover:shadow-md hover:-translate-y-1 active:scale-[0.99] rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-200 ${
            filter === "all"
              ? "border-2 border-light-primary ring-2 ring-light-primary/15"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded-md bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-200">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">groups</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              All learners ({progressList.length})
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">3 theory · 6 sim · 10 road</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilter("llr_pending")}
          style={{ animationDelay: "50ms" }}
          className={`group animate-fade-slide-up h-full text-left bg-light-surface-container-lowest shadow-sm hover:shadow-md hover:-translate-y-1 active:scale-[0.99] rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-200 ${
            filter === "llr_pending"
              ? "border-2 border-light-primary ring-2 ring-light-primary/15"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-200">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">badge</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              LLR Pending ({llrPendingCount})
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Awaiting RTO documents</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilter("ready")}
          style={{ animationDelay: "100ms" }}
          className={`group animate-fade-slide-up h-full text-left bg-light-surface-container-lowest shadow-sm hover:shadow-md hover:-translate-y-1 active:scale-[0.99] rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-200 ${
            filter === "ready"
              ? "border-2 border-light-primary ring-2 ring-light-primary/15"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-200">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">verified</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              Course Complete ({readyCount})
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Completed 19/19 sessions</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilter("dl")}
          style={{ animationDelay: "150ms" }}
          className={`group animate-fade-slide-up h-full text-left bg-light-surface-container-lowest shadow-sm hover:shadow-md hover:-translate-y-1 active:scale-[0.99] rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-200 ${
            filter === "dl"
              ? "border-2 border-light-primary ring-2 ring-light-primary/15"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded-md bg-light-tertiary-container text-light-on-tertiary-container flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-200">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">directions_car</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              Driving Licence ({dlCount})
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Applied, Scheduled &amp; Issued</p>
          </div>
        </button>
      </section>

      {/* Course & Licence Overview Widgets */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-md items-stretch">
        {/* Widget 1: Training Curriculum Progress */}
        <article
          style={{ animationDelay: "180ms" }}
          className="animate-fade-slide-up bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md shadow-sm hover:shadow-md transition-shadow duration-200 flex flex-col justify-between gap-gutter-sm"
        >
          <div className="flex items-center justify-between gap-gutter-sm">
            <div>
              <h3 className="font-headline text-label-lg text-light-on-surface">Batch 3/6/10 completion</h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Session coverage across active learners
              </p>
            </div>
            <span className="w-9 h-9 rounded-md bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">donut_large</span>
            </span>
          </div>
          <div className="flex flex-col gap-2.5">
            <div>
              <div className="flex items-center justify-between text-label-sm font-label mb-1">
                <span className="text-light-on-surface-variant">Theory classes</span>
                <span className="font-mono text-light-on-surface tabular-nums">
                  {totalTheoryDone} / {totalTheoryReq}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-light-surface-container overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0B2E59] transition-all duration-500"
                  style={{ width: `${totalTheoryReq > 0 ? Math.min(100, Math.round((totalTheoryDone / totalTheoryReq) * 100)) : 0}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between text-label-sm font-label mb-1">
                <span className="text-light-on-surface-variant">Simulator classes</span>
                <span className="font-mono text-light-on-surface tabular-nums">
                  {totalSimDone} / {totalSimReq}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-light-surface-container overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#01677C] transition-all duration-500"
                  style={{ width: `${totalSimReq > 0 ? Math.min(100, Math.round((totalSimDone / totalSimReq) * 100)) : 0}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between text-label-sm font-label mb-1">
                <span className="text-light-on-surface-variant">On-road training</span>
                <span className="font-mono text-light-on-surface tabular-nums">
                  {totalOnroadDone} / {totalOnroadReq}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-light-surface-container overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                  style={{ width: `${totalOnroadReq > 0 ? Math.min(100, Math.round((totalOnroadDone / totalOnroadReq) * 100)) : 0}%` }}
                />
              </div>
            </div>
          </div>
        </article>

        {/* Widget 2: LLR Pipeline */}
        <article
          style={{ animationDelay: "220ms" }}
          className="animate-fade-slide-up bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md shadow-sm hover:shadow-md transition-shadow duration-200 flex flex-col justify-between gap-gutter-sm"
        >
          <div className="flex items-center justify-between gap-gutter-sm">
            <div>
              <h3 className="font-headline text-label-lg text-light-on-surface">LLR status breakdown</h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Learner Licence stage distribution
              </p>
            </div>
            <span className="w-9 h-9 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">assignment_ind</span>
            </span>
          </div>
          <div className="grid grid-cols-3 gap-gutter-xs">
            <div className="rounded bg-light-surface-container-low p-gutter-sm text-center border border-light-outline-variant/60">
              <p className="font-mono text-headline-sm text-light-on-surface tabular-nums">{llrNotAppliedCount}</p>
              <p className="font-label text-label-sm text-light-on-surface-variant mt-0.5">Not Applied</p>
            </div>
            <div className="rounded bg-amber-50/70 p-gutter-sm text-center border border-amber-200/80">
              <p className="font-mono text-headline-sm text-amber-800 tabular-nums">{llrAppliedCount}</p>
              <p className="font-label text-label-sm text-amber-700 mt-0.5">Applied</p>
            </div>
            <div className="rounded bg-emerald-50/70 p-gutter-sm text-center border border-emerald-200/80">
              <p className="font-mono text-headline-sm text-emerald-800 tabular-nums">{llrIssuedCount}</p>
              <p className="font-label text-label-sm text-emerald-700 mt-0.5">LLR Issued</p>
            </div>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Click any student row below to update LLR numbers or upload RTO documents.
          </p>
        </article>

        {/* Widget 3: Driving Licence & Documents */}
        <article
          style={{ animationDelay: "260ms" }}
          className="animate-fade-slide-up bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md shadow-sm hover:shadow-md transition-shadow duration-200 flex flex-col justify-between gap-gutter-sm"
        >
          <div className="flex items-center justify-between gap-gutter-sm">
            <div>
              <h3 className="font-headline text-label-lg text-light-on-surface">DL &amp; uploaded files</h3>
              <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                {documents.length} total RTO documents stored
              </p>
            </div>
            <span className="w-9 h-9 rounded-md bg-light-tertiary-container text-light-on-tertiary-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">folder_open</span>
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-xs">
            <div className="rounded bg-light-surface-container-low p-gutter-xs text-center border border-light-outline-variant/60">
              <p className="font-mono text-label-lg text-light-on-surface tabular-nums">{dlNotEligibleCount}</p>
              <p className="font-label text-[11px] text-light-on-surface-variant">Not Eligible</p>
            </div>
            <div className="rounded bg-light-surface-container-low p-gutter-xs text-center border border-light-outline-variant/60">
              <p className="font-mono text-label-lg text-light-on-surface tabular-nums">{dlAppliedCount}</p>
              <p className="font-label text-[11px] text-light-on-surface-variant">Applied</p>
            </div>
            <div className="rounded bg-sky-50/80 p-gutter-xs text-center border border-sky-200/80">
              <p className="font-mono text-label-lg text-sky-800 tabular-nums">{dlScheduledCount}</p>
              <p className="font-label text-[11px] text-sky-700">Scheduled</p>
            </div>
            <div className="rounded bg-emerald-50/80 p-gutter-xs text-center border border-emerald-200/80">
              <p className="font-mono text-label-lg text-emerald-800 tabular-nums">{dlIssuedCount}</p>
              <p className="font-label text-[11px] text-emerald-700">DL Issued</p>
            </div>
          </div>
          <div className="flex items-center justify-between gap-gutter-sm pt-1 border-t border-light-outline-variant/70">
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Manual RTO status verification
            </span>
            {selected && (
              <button
                type="button"
                onClick={() => handleSelectRow(selected)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-sm transition-colors"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">edit_document</span>
                <span>Manage {selected.studentName.split(" ")[0]}</span>
              </button>
            )}
          </div>
        </article>
      </section>

      {pageToast && (
        <p
          role="status"
          className="animate-fade-slide-up rounded border border-emerald-300 bg-emerald-50 px-gutter-md py-gutter-sm font-label text-label-md text-emerald-900"
        >
          {pageToast}
        </p>
      )}

      {/* Full-width Student 3/6/10 Progress Table */}
      <section
        style={{ animationDelay: "300ms" }}
        className="animate-fade-slide-up w-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-sm overflow-hidden"
      >
        <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant bg-light-surface-container-low/50 flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Student 3/6/10 progress
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Click any student row to open the LLR &amp; Driving Licence popup and manage documents
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-xs">
            <span className="px-2.5 py-1 rounded-full bg-white border border-light-outline-variant font-label text-label-sm text-light-on-surface tabular-nums">
              Showing {filtered.length} of {progressList.length} learners
            </span>
            {(filter !== "all" || search.trim() !== "") && (
              <button
                type="button"
                onClick={() => {
                  setFilter("all");
                  setSearch("");
                }}
                className="px-2.5 py-1 rounded-full border border-light-outline-variant bg-white hover:bg-light-surface-container font-label text-label-sm text-light-primary transition-colors"
              >
                Reset filter
              </button>
            )}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Student</th>
                <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">T · S · R Completed</th>
                <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">LLR status</th>
                <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">LLR Expiring date</th>
                <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">DL status</th>
                <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">DL Scheduled date</th>
                <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right whitespace-nowrap">Docs &amp; Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-gutter-lg py-gutter-xl text-center">
                    <p className="font-headline text-label-lg text-light-on-surface">
                      No learners match this filter
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                      Try clearing your search query or switching to All learners.
                    </p>
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const totalReq = p.theoryRequired + p.simulatorRequired + p.onroadRequired;
                  const totalDone = p.theoryCompleted + p.simulatorCompleted + p.onroadCompleted;
                  const pct = totalReq > 0 ? Math.min(100, Math.round((totalDone / totalReq) * 100)) : 0;
                  const active = detailOpen && selected?.studentId === p.studentId;
                  const studentDocCount = documents.filter((d) => d.studentId === p.studentId).length;
                  return (
                    <tr
                      key={p.studentId}
                      onClick={() => handleSelectRow(p)}
                      className={`cursor-pointer transition-colors duration-150 ${
                        active
                          ? "bg-light-secondary-container/50 border-l-4 border-l-light-primary"
                          : "hover:bg-light-surface-container-low/75"
                      }`}
                    >
                      <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                        <div className="flex items-center gap-gutter-sm">
                          <span
                            className={`w-9 h-9 rounded-full flex items-center justify-center font-label text-label-sm shrink-0 transition-colors ${
                              active
                                ? "bg-light-primary text-light-on-primary"
                                : "bg-light-secondary-container text-light-primary"
                            }`}
                          >
                            {getInitials(p.studentName)}
                          </span>
                          <div>
                            <p className="font-label text-label-lg text-light-on-surface">{p.studentName}</p>
                            <p className="font-mono text-mono-sm text-light-primary tabular-nums">
                              {formatMobileDisplay(p.registerNumber)} · {p.courseName}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                        <div className="flex items-center gap-gutter-sm">
                          <span className="font-mono text-mono-md text-light-on-surface tabular-nums">
                            {totalDone} / {totalReq}
                          </span>
                          <div className="flex items-center gap-1 text-[11px] font-mono tabular-nums">
                            <span className="px-1.5 py-0.5 rounded bg-light-surface-container text-light-on-surface-variant">
                              T {p.theoryCompleted}/{p.theoryRequired}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-light-surface-container text-light-on-surface-variant">
                              S {p.simulatorCompleted}/{p.simulatorRequired}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-light-surface-container text-light-on-surface-variant">
                              R {p.onroadCompleted}/{p.onroadRequired}
                            </span>
                          </div>
                        </div>
                        <div className="w-36 h-1.5 rounded-full bg-light-surface-container mt-1.5 overflow-hidden">
                          <div
                            className="h-full bg-light-primary rounded-full transition-all duration-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <StatusBadge
                          label={p.llrStatus}
                          tone={
                            p.llrStatus === "LLR Issued"
                              ? "success"
                              : p.llrStatus === "Applied"
                                ? "warning"
                                : "neutral"
                          }
                        />
                        {p.llrNumber && (
                          <p className="font-mono text-[11px] text-light-on-surface-variant mt-0.5 tabular-nums">
                            {p.llrNumber}
                          </p>
                        )}
                      </td>
                      <td
                        className={`px-gutter-md py-gutter-sm font-body text-body-sm tabular-nums whitespace-nowrap ${
                          p.llrExpiryDate && p.llrExpiryDate < today
                            ? "text-light-error font-label"
                            : "text-light-on-surface-variant"
                        }`}
                      >
                        {p.llrExpiryDate ? formatDateDisplay(p.llrExpiryDate) : "—"}
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <StatusBadge
                          label={p.dlStatus}
                          tone={
                            p.dlStatus === "DL Issued"
                              ? "success"
                              : p.dlStatus === "DL Test Scheduled"
                                ? "info"
                                : "neutral"
                          }
                        />
                        {p.dlNumber && (
                          <p className="font-mono text-[11px] text-light-on-surface-variant mt-0.5 tabular-nums">
                            {p.dlNumber}
                          </p>
                        )}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                        {p.dlScheduledDate || p.dlDate
                          ? formatDateDisplay(p.dlScheduledDate || p.dlDate)
                          : "—"}
                      </td>
                      <td className="px-gutter-md py-gutter-sm text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-gutter-xs">
                          <span className="px-2 py-0.5 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                            {studentDocCount} {studentDocCount === 1 ? "file" : "files"}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectRow(p);
                            }}
                            className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-sm transition-colors"
                          >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">edit_document</span>
                            <span>Manage</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* LLR & Driving Licence Management Popup Modal */}
      {detailOpen && selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tracking-modal-title"
          className="animate-backdrop-fade fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-gutter-md"
          onClick={() => !savingTracking && setDetailOpen(false)}
        >
          <section
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop w-full max-w-2xl max-h-[90vh] bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-2xl overflow-hidden flex flex-col"
          >
            <header className="bg-gradient-to-r from-[#0B2E59] to-[#174680] text-white p-gutter-lg flex items-start justify-between gap-gutter-sm shrink-0">
              <div className="flex items-center gap-gutter-sm min-w-0">
                <span className="w-12 h-12 rounded-full bg-white/15 border border-white/25 text-white font-headline text-label-lg flex items-center justify-center shrink-0">
                  {getInitials(selected.studentName)}
                </span>
                <div className="min-w-0">
                  <h2 id="tracking-modal-title" className="font-headline text-headline-sm text-white truncate">
                    {selected.studentName}
                  </h2>
                  <p className="font-mono text-mono-md text-white/90 tabular-nums">
                    Reg. {formatMobileDisplay(selected.registerNumber)} · {selected.courseName}
                  </p>
                  <p className="font-body text-body-sm text-white/75 mt-0.5 tabular-nums">
                    Pending: {Math.max(0, selected.theoryRequired - selected.theoryCompleted)} Theory ·{" "}
                    {Math.max(0, selected.simulatorRequired - selected.simulatorCompleted)} Simulator ·{" "}
                    {Math.max(0, selected.onroadRequired - selected.onroadCompleted)} On-road
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close course tracking popup"
                disabled={savingTracking}
                onClick={() => setDetailOpen(false)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
              </button>
            </header>

            <div className="p-gutter-lg flex flex-col gap-gutter-md overflow-y-auto">
              {/* 3/6/10 Session Pills */}
              <div className="grid grid-cols-3 gap-gutter-sm">
                <div className="rounded bg-light-surface-container-low p-gutter-sm text-center border border-light-outline-variant/60">
                  <p className="font-label text-label-sm text-light-on-surface-variant">Theory</p>
                  <p className="font-mono text-label-lg text-light-on-surface tabular-nums mt-0.5">
                    {selected.theoryCompleted}/{selected.theoryRequired}
                  </p>
                </div>
                <div className="rounded bg-light-surface-container-low p-gutter-sm text-center border border-light-outline-variant/60">
                  <p className="font-label text-label-sm text-light-on-surface-variant">Simulator</p>
                  <p className="font-mono text-label-lg text-light-on-surface tabular-nums mt-0.5">
                    {selected.simulatorCompleted}/{selected.simulatorRequired}
                  </p>
                </div>
                <div className="rounded bg-light-surface-container-low p-gutter-sm text-center border border-light-outline-variant/60">
                  <p className="font-label text-label-sm text-light-on-surface-variant">On-road</p>
                  <p className="font-mono text-label-lg text-light-on-surface tabular-nums mt-0.5">
                    {selected.onroadCompleted}/{selected.onroadRequired}
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveTracking} className="flex flex-col gap-gutter-sm">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-light-on-surface">LLR Status</span>
                    <select
                      disabled={user.role !== "admin" && user.role !== "manager"}
                      value={llrStatus}
                      onChange={(e) => setLlrStatus(e.target.value as LlrStatus)}
                      className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                    >
                      <option value="Not Applied">Not Applied</option>
                      <option value="Applied">Applied</option>
                      <option value="LLR Issued">LLR Issued</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-light-on-surface">LLR Expiring date</span>
                    <input
                      disabled={user.role !== "admin" && user.role !== "manager"}
                      type="date"
                      value={llrExpiryDate}
                      onChange={(e) => setLlrExpiryDate(e.target.value)}
                      className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-light-on-surface">LLR Number</span>
                    <input
                      id="llr-number"
                      disabled={user.role !== "admin" && user.role !== "manager"}
                      type="text"
                      value={llrNumber}
                      onChange={(e) => setLlrNumber(e.target.value)}
                      placeholder="TN58-2026-..."
                      className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-sm"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-light-on-surface">DL Scheduled date</span>
                    <input
                      disabled={user.role !== "admin" && user.role !== "manager"}
                      type="date"
                      value={dlScheduledDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDlScheduledDate(val);
                        setDlDate(val);
                      }}
                      className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-light-on-surface">DL Status</span>
                    <select
                      disabled={user.role !== "admin" && user.role !== "manager"}
                      value={dlStatus}
                      onChange={(e) => setDlStatus(e.target.value as DlStatus)}
                      className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                    >
                      <option value="Not Eligible">Not Eligible</option>
                      <option value="Applied">Applied</option>
                      <option value="DL Test Scheduled">DL Test Scheduled</option>
                      <option value="DL Issued">DL Issued</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-light-on-surface">DL Number</span>
                    <input
                      disabled={user.role !== "admin" && user.role !== "manager"}
                      type="text"
                      value={dlNumber}
                      onChange={(e) => setDlNumber(e.target.value)}
                      placeholder="TN58 2026..."
                      className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-sm"
                    />
                  </label>
                </div>

                {(user.role === "admin" || user.role === "manager") && (
                  <>
                    <div className="p-gutter-sm rounded border border-dashed border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-xs">
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <span className="font-label text-label-sm text-light-on-surface">
                          Attach LLR / DL document
                        </span>
                        <select
                          value={uploadDocType}
                          onChange={(e) => setUploadDocType(e.target.value as "llr" | "dl")}
                          className="rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm py-0.5"
                        >
                          <option value="llr">LLR Document</option>
                          <option value="dl">Driving Licence</option>
                        </select>
                      </div>
                      <CameraPhotoPicker
                        accept=".pdf,image/*"
                        value={uploadFile}
                        onChange={setUploadFile}
                        defaultFacing="environment"
                        compact
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={savingTracking}
                      className="w-full py-gutter-sm px-gutter-md rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container disabled:opacity-50 transition-colors duration-state-change"
                    >
                      {savingTracking ? "Saving update..." : "Save licence update"}
                    </button>
                  </>
                )}

                {error && <p className="font-label text-label-md text-light-error">{error}</p>}
                {toast && <p className="font-label text-label-md text-success">{toast}</p>}
              </form>

              {/* Uploaded Documents */}
              <div className="border-t border-light-outline-variant pt-gutter-sm flex flex-col gap-gutter-xs">
                <p className="font-label text-label-md text-light-on-surface-variant">
                  Uploaded licence documents ({selectedDocs.length})
                </p>
                {selectedDocs.length === 0 ? (
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    No documents uploaded yet.
                  </p>
                ) : (
                  selectedDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-gutter-sm p-gutter-xs rounded bg-light-surface-container-low"
                    >
                      <div className="min-w-0">
                        <p className="font-label text-label-sm text-light-on-surface truncate">
                          {doc.documentType.toUpperCase()} · {doc.fileName}
                        </p>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          By {doc.uploadedBy} · {formatDateDisplay(doc.uploadedAt)}
                        </p>
                      </div>
                      <a
                        href={`/api/tracking?docId=${encodeURIComponent(doc.id)}`}
                        className="shrink-0 inline-flex items-center gap-1 px-gutter-xs py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-primary hover:bg-light-surface-container"
                      >
                        <span className="material-symbols-outlined text-[15px]">download</span>
                        <span>Download</span>
                      </a>
                    </div>
                  ))
                )}
                <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                  Note: LLR &amp; Driving Licence statuses are manually updated by authorized school staff; uploaded files do not trigger automatic RTO approval.
                </p>
              </div>
            </div>
          </section>
        </div>
      )}
    </CrmShell>
  );
}
