"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CrmShell } from "@/components/CrmShell";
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
  const router = useRouter();
  const [progressList, setProgressList] = useState<CourseProgress[]>(initialProgress);
  const [documents, setDocuments] = useState<StudentDocument[]>(initialDocuments);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "ready" | "llr_pending" | "dl">("all");
  const [selectedStudentId, setSelectedStudentId] = useState(
    initialProgress[0]?.studentId || ""
  );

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
  const [uploadFile, setUploadFile] = useState<{
    fileName: string;
    fileType: string;
    base64Content: string;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) {
      setUploadFile(null);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setUploadFile({
        fileName: file.name,
        fileType: file.type || "application/pdf",
        base64Content: typeof reader.result === "string" ? reader.result : "",
      });
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveTracking(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setToast(null);
    setError(null);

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
    router.refresh();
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
          className={`h-full text-left bg-light-surface-container-lowest shadow-sm hover:shadow-md hover:-translate-y-0.5 rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-state-change ${
            filter === "all"
              ? "border-2 border-light-primary ring-2 ring-light-primary/15"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded-md bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0">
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
          className={`h-full text-left bg-light-surface-container-lowest shadow-sm hover:shadow-md hover:-translate-y-0.5 rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-state-change ${
            filter === "llr_pending"
              ? "border-2 border-light-primary ring-2 ring-light-primary/15"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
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
          className={`h-full text-left bg-light-surface-container-lowest shadow-sm hover:shadow-md hover:-translate-y-0.5 rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-state-change ${
            filter === "ready"
              ? "border-2 border-light-primary ring-2 ring-light-primary/15"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0">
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
          className={`h-full text-left bg-light-surface-container-lowest shadow-sm hover:shadow-md hover:-translate-y-0.5 rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-state-change ${
            filter === "dl"
              ? "border-2 border-light-primary ring-2 ring-light-primary/15"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded-md bg-light-tertiary-container text-light-on-tertiary-container flex items-center justify-center shrink-0">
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

      {/* Master-Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <section className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-sm overflow-hidden">
          <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant bg-light-surface-container-low/50">
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Student 3/6/10 progress
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Click a student to view pending classes or manage LLR &amp; Driving Licence files
            </p>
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
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filtered.map((p) => {
                  const totalReq = p.theoryRequired + p.simulatorRequired + p.onroadRequired;
                  const totalDone = p.theoryCompleted + p.simulatorCompleted + p.onroadCompleted;
                  const active = selected?.studentId === p.studentId;
                  return (
                    <tr
                      key={p.studentId}
                      onClick={() => handleSelectRow(p)}
                      className={`cursor-pointer transition-colors duration-state-change ${
                        active
                          ? "bg-light-secondary-container/50 border-l-4 border-l-light-primary"
                          : "hover:bg-light-surface-container-low/75"
                      }`}
                    >
                      <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                        <div className="flex items-center gap-gutter-sm">
                          <span
                            className={`w-8 h-8 rounded-full flex items-center justify-center font-label text-label-sm shrink-0 ${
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
                              {formatMobileDisplay(p.registerNumber)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                        <p className="font-mono text-mono-md text-light-on-surface tabular-nums">
                          {totalDone} / {totalReq} ({p.theoryCompleted}·{p.simulatorCompleted}·{p.onroadCompleted})
                        </p>
                        <div className="w-28 h-1.5 rounded-full bg-light-surface-container mt-1 overflow-hidden">
                          <div
                            className="h-full bg-light-primary rounded-full"
                            style={{ width: `${Math.min(100, Math.round((totalDone / totalReq) * 100))}%` }}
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
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                        {p.dlScheduledDate || p.dlDate
                          ? formatDateDisplay(p.dlScheduledDate || p.dlDate)
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right 5 Cols: LLR & DL Management + Document Uploads */}
        {selected && (
          <section className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-sm overflow-hidden flex flex-col">
            <header className="bg-gradient-to-r from-[#0B2E59] to-[#174680] text-white p-gutter-lg flex items-center gap-gutter-sm">
              <span className="w-11 h-11 rounded-full bg-white/15 border border-white/25 text-white font-headline text-label-lg flex items-center justify-center shrink-0">
                {getInitials(selected.studentName)}
              </span>
              <div className="min-w-0">
                <h2 className="font-headline text-headline-sm text-white truncate">
                  {selected.studentName}
                </h2>
                <p className="font-mono text-mono-md text-white/90 tabular-nums">
                  Reg. {formatMobileDisplay(selected.registerNumber)} · {selected.courseName}
                </p>
                <p className="font-body text-body-sm text-white/75 mt-1 tabular-nums">
                  Pending: {Math.max(0, selected.theoryRequired - selected.theoryCompleted)} Theory ·{" "}
                  {Math.max(0, selected.simulatorRequired - selected.simulatorCompleted)} Simulator ·{" "}
                  {Math.max(0, selected.onroadRequired - selected.onroadCompleted)} On-road
                </p>
              </div>
            </header>
            <div className="p-gutter-lg flex flex-col gap-gutter-md">

            <form onSubmit={handleSaveTracking} className="flex flex-col gap-gutter-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">LLR Status</span>
                  <select
                    disabled={user.role !== "admin"}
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
                    disabled={user.role !== "admin"}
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
                    disabled={user.role !== "admin"}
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
                    disabled={user.role !== "admin"}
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
                    disabled={user.role !== "admin"}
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
                    disabled={user.role !== "admin"}
                    type="text"
                    value={dlNumber}
                    onChange={(e) => setDlNumber(e.target.value)}
                    placeholder="TN58 2026..."
                    className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-sm"
                  />
                </label>
              </div>

              {user.role === "admin" && (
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
                    <input
                      type="file"
                      accept=".pdf,image/*"
                      onChange={handleFileChange}
                      className="font-body text-body-sm text-light-on-surface-variant"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-gutter-sm px-gutter-md rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change"
                  >
                    Save licence update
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
        )}
      </div>
    </CrmShell>
  );
}
