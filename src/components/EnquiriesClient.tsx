"use client";

import React, { useEffect, useState } from "react";
import { CrmShell } from "@/components/CrmShell";
import { StatusBadge } from "@/components/StatusBadge";
import { SessionUser } from "@/lib/auth/session";
import {
  CoursePackage,
  Enquiry,
  EnquiryStatus,
  FollowUp,
  MessageLog,
  ReminderTemplate,
} from "@/types/crm";
import {
  addDaysIsoDate,
  formatDateDisplay,
  formatMobileDisplay,
  getInitials,
} from "@/lib/format";

const PIPELINE_STAGES: Array<{
  stage: 1 | 2 | 3 | 4;
  title: string;
  scheduleLabel: string;
}> = [
  { stage: 1, title: "First Follow-up", scheduleLabel: "3 days after enquiry" },
  { stage: 2, title: "Second Follow-up", scheduleLabel: "6 days after enquiry" },
  { stage: 3, title: "Third Follow-up", scheduleLabel: "9 days after enquiry" },
  { stage: 4, title: "Fourth Follow-up", scheduleLabel: "12 days after enquiry" },
];

function getFollowUpColorClasses(status: FollowUp["status"]): {
  card: string;
  badge: string;
  dot: string;
} {
  if (status === "Completed") {
    return {
      card: "border-emerald-400 bg-emerald-50/75",
      badge: "bg-emerald-100 text-emerald-900 border border-emerald-300",
      dot: "bg-emerald-500",
    };
  }
  if (status === "Due Today") {
    return {
      card: "border-amber-400 bg-amber-50/75",
      badge: "bg-amber-100 text-amber-900 border border-amber-300",
      dot: "bg-amber-500",
    };
  }
  if (status === "Overdue") {
    return {
      card: "border-red-400 bg-red-50/75",
      badge: "bg-red-100 text-red-900 border border-red-300",
      dot: "bg-red-500",
    };
  }
  return {
    card: "border-light-outline-variant bg-light-surface-container-low",
    badge: "bg-light-surface-container text-light-on-surface-variant border border-light-outline-variant",
    dot: "bg-slate-400",
  };
}

interface EnquiriesClientProps {
  user: SessionUser;
  today: string;
  initialEnquiries: Enquiry[];
  initialFollowUps: FollowUp[];
  initialMessageLogs: MessageLog[];
  templates: ReminderTemplate[];
  courses: CoursePackage[];
}

export function EnquiriesClient({
  user,
  today,
  initialEnquiries,
  initialFollowUps,
  initialMessageLogs,
  templates,
  courses,
}: EnquiriesClientProps) {
  const [enquiries, setEnquiries] = useState<Enquiry[]>(initialEnquiries);
  const [followUps, setFollowUps] = useState<FollowUp[]>(initialFollowUps);
  const [messageLogs, setMessageLogs] = useState<MessageLog[]>(initialMessageLogs);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "due" | "converted" | "unconverted" | "closed">("all");
  const [selectedStage, setSelectedStage] = useState<1 | 2 | 3 | 4>(1);
  const [pipelineMode, setPipelineMode] = useState<"pending" | "all">("pending");
  const [stageNotes, setStageNotes] = useState<Record<string, string>>({});
  const [selectedId, setSelectedId] = useState<string>(initialEnquiries[0]?.id || "");
  const [detailOpen, setDetailOpen] = useState(false);

  // New enquiry panel state
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState("");
  const [newMobile, setNewMobile] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newSource, setNewSource] = useState("Walk-in");
  const [newAddress, setNewAddress] = useState("");
  const [newInquiryFor, setNewInquiryFor] = useState<"Self" | "Others">("Self");
  const [newInquiryForOther, setNewInquiryForOther] = useState("");
  const [newCourse, setNewCourse] = useState(courses[0]?.name || "Basic");
  const [newInquiryType, setNewInquiryType] = useState<"Hot" | "Cold" | "Warm">("Warm");
  const [newEnquiryDate, setNewEnquiryDate] = useState(today);
  const [newFuDate, setNewFuDate] = useState(() => addDaysIsoDate(today, 3));
  const [newNotes, setNewNotes] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [addWarning, setAddWarning] = useState<string | null>(null);

  // Follow-up & Reminder state
  const [fuDate, setFuDate] = useState(today);
  const [fuTime, setFuTime] = useState("10:30");
  const [fuNotes, setFuNotes] = useState("");
  const channel = "whatsapp" as const;
  const templateName = templates[0]?.name || "Enquiry Follow-up";
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [savingAdd, setSavingAdd] = useState(false);
  const [busyFollowUpId, setBusyFollowUpId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Convert to admission modal
  const [convertOpen, setConvertOpen] = useState(false);
  const [convName, setConvName] = useState("");
  const [convAddress, setConvAddress] = useState("Madurai");
  const [convEmail, setConvEmail] = useState("");
  const [convCourseId, setConvCourseId] = useState(courses[0]?.id || "");
  const [convDiscount, setConvDiscount] = useState("0");
  const [convPaid, setConvPaid] = useState("4000");
  const [convMode, setConvMode] = useState<"UPI / GPay" | "Cash" | "Card" | "Bank Transfer">("UPI / GPay");

  const selected = enquiries.find((e) => e.id === selectedId) || enquiries[0];
  const selectedFollowUps = selected
    ? followUps
        .filter((f) => f.enquiryId === selected.id)
        .sort((a, b) => (a.followUpStage ?? 99) - (b.followUpStage ?? 99))
    : [];
  const selectedLogs = selected
    ? messageLogs.filter((m) => m.enquiryId === selected.id)
    : [];

  useEffect(() => {
    if (!detailOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setDetailOpen(false);
        setConvertOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [detailOpen]);

  function openEnquiryPopup(id: string) {
    setSelectedId(id);
    setActionToast(null);
    setActionError(null);
    setConvertOpen(false);
    setDetailOpen(true);
  }

  function getActiveFollowUpForEnquiry(enqId: string): FollowUp | undefined {
    return followUps
      .filter(
        (f) =>
          f.enquiryId === enqId &&
          f.followUpStage !== undefined &&
          f.status !== "Completed" &&
          f.status !== "Stopped"
      )
      .sort((a, b) => (a.followUpStage ?? 9) - (b.followUpStage ?? 9))[0];
  }

  function getEnquiryVisualFollowUpStatus(enq: Enquiry): FollowUp["status"] {
    if (enq.status === "Converted") return "Completed";
    const enqFus = followUps.filter((f) => f.enquiryId === enq.id && f.followUpStage !== undefined);
    const active = getActiveFollowUpForEnquiry(enq.id);
    if (active) return active.status;
    if (enqFus.length > 0 && enqFus.every((f) => f.status === "Completed")) {
      return "Completed";
    }
    return "Upcoming";
  }

  const dueCount = enquiries.filter((e) => {
    if (e.status === "Converted" || e.status === "Not Interested" || e.status === "Unconverted") {
      return false;
    }
    const active = getActiveFollowUpForEnquiry(e.id);
    return active?.status === "Due Today" || active?.status === "Overdue" || e.status === "Follow-up Due";
  }).length;
  const convertedCount = enquiries.filter((e) => e.status === "Converted").length;
  const unconvertedCount = enquiries.filter((e) => e.status === "Unconverted").length;
  const conversionRate =
    enquiries.length > 0 ? Math.round((convertedCount / enquiries.length) * 100) : 0;
  const hotLeadsCount = enquiries.filter(
    (e) =>
      e.inquiryType === "Hot" &&
      e.status !== "Converted" &&
      e.status !== "Not Interested" &&
      e.status !== "Unconverted"
  ).length;

  const filtered = enquiries.filter((e) => {
    const q = search.trim().toLowerCase();
    const matchesQ =
      !q ||
      e.prospectName.toLowerCase().includes(q) ||
      e.mobile.includes(q) ||
      (e.email || "").toLowerCase().includes(q) ||
      (e.address || "").toLowerCase().includes(q) ||
      (e.inquiryFor || "").toLowerCase().includes(q) ||
      e.courseInterest.toLowerCase().includes(q);
    if (!matchesQ) return false;
    if (filter === "due") {
      if (e.status === "Converted" || e.status === "Not Interested" || e.status === "Unconverted") {
        return false;
      }
      const active = getActiveFollowUpForEnquiry(e.id);
      return active?.status === "Due Today" || active?.status === "Overdue" || e.status === "Follow-up Due";
    }
    if (filter === "converted") return e.status === "Converted";
    if (filter === "unconverted") return e.status === "Unconverted";
    if (filter === "closed") return e.status === "Not Interested";
    return true;
  });

  function mergeEnquiryFollowUps(updatedList: FollowUp[]) {
    setFollowUps((prev) => {
      const byId = new Map<string, FollowUp>(updatedList.map((f) => [f.id, f]));
      const existingIds = new Set(prev.map((f) => f.id));
      const merged = prev.map((f) => byId.get(f.id) || f);
      const added = updatedList.filter((f) => !existingIds.has(f.id));
      return [...added, ...merged];
    });
  }

  async function handleAddEnquiry(e: React.FormEvent) {
    e.preventDefault();
    setAddError(null);
    setAddWarning(null);
    setActionError(null);
    setActionToast(null);
    setSavingAdd(true);
    try {
      const res = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prospectName: newName,
          mobile: newMobile,
          email: newEmail,
          source: newSource,
          address: newAddress,
          inquiryFor:
            newInquiryFor === "Others"
              ? newInquiryForOther.trim()
                ? `Others (${newInquiryForOther.trim()})`
                : "Others"
              : "Self",
          courseInterest: newCourse,
          inquiryType: newInquiryType,
          enquiryDate: newEnquiryDate || undefined,
          followUpDate: newFuDate || undefined,
          notes: newNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAddError(data.error || "Failed to save enquiry");
        return;
      }
      setEnquiries((prev) => [data.enquiry, ...prev]);
      if (Array.isArray(data.followUps)) {
        mergeEnquiryFollowUps(data.followUps);
      }
      setSelectedId(data.enquiry.id);
      if (data.duplicateWarning) {
        setAddWarning(
          `Duplicate mobile warning: ${formatMobileDisplay(newMobile)} already has a previous enquiry.`
        );
      }
      setActionToast(`Added enquiry for ${data.enquiry.prospectName}.`);
      setNewName("");
      setNewMobile("");
      setNewEmail("");
      setNewAddress("");
      setNewInquiryFor("Self");
      setNewInquiryForOther("");
      setNewEnquiryDate(today);
      setNewFuDate(addDaysIsoDate(today, 3));
      setNewNotes("");
      setShowAdd(false);
    } catch {
      setAddError("Network error while saving enquiry.");
    } finally {
      setSavingAdd(false);
    }
  }

  async function handleStatusChange(status: EnquiryStatus) {
    if (!selected) return;
    const targetId = selected.id;
    const previousEnquiry = selected;
    if (previousEnquiry.status === status) return;
    setActionError(null);
    setActionToast(`Status updated to ${status}.`);
    setBusyAction("status");
    setEnquiries((prev) =>
      prev.map((e) => (e.id === targetId ? { ...e, status } : e))
    );
    try {
      const res = await fetch("/api/enquiries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: targetId, status }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEnquiries((prev) =>
          prev.map((e) => (e.id === targetId ? previousEnquiry : e))
        );
        setActionToast(null);
        setActionError(data.error || "Unable to update enquiry status");
        return;
      }
      setEnquiries((prev) =>
        prev.map((e) => (e.id === targetId ? data.enquiry || { ...e, status } : e))
      );
      if (Array.isArray(data.enquiryFollowUps)) {
        mergeEnquiryFollowUps(data.enquiryFollowUps);
      } else if (Array.isArray(data.followUps)) {
        setFollowUps(data.followUps);
      }
    } catch {
      setEnquiries((prev) =>
        prev.map((e) => (e.id === targetId ? previousEnquiry : e))
      );
      setActionToast(null);
      setActionError("Network error while updating enquiry status.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleScheduleFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setActionToast(null);
    setActionError(null);
    setBusyAction("schedule");
    try {
      const res = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "schedule_followup",
          enquiryId: selected.id,
          dueDate: fuDate,
          dueTime: fuTime,
          templateName,
          notes: fuNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || "Could not schedule follow-up");
        return;
      }
      setFollowUps((prev) => [data.followUp, ...prev]);
      setEnquiries((prev) =>
        prev.map((enq) =>
          enq.id === selected.id ? { ...enq, status: "Follow-up Due" } : enq
        )
      );
      setFuNotes("");
      setActionToast(`Follow-up scheduled for ${formatDateDisplay(fuDate)}.`);
    } catch {
      setActionError("Network error while scheduling follow-up.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDispatchReminder() {
    if (!selected) return;
    setActionToast(null);
    setActionError(null);
    setBusyAction("reminder");
    try {
      const res = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "dispatch_reminder",
          enquiryId: selected.id,
          recipient: selected.mobile,
          recipientName: selected.prospectName,
          courseInterest: selected.courseInterest,
          channel,
          templateName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || "Reminder dispatch failed");
        return;
      }
      setMessageLogs((prev) => [data.messageLog, ...prev]);
      setActionToast(
        `Reminder logged (${channel.toUpperCase()}): ${data.messageLog.providerStatus.replace("_", " ")}.`
      );
    } catch {
      setActionError("Network error while dispatching reminder.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCompleteFollowUp(
    fu: FollowUp,
    customResponseNotes?: string
  ) {
    setActionError(null);
    setActionToast(null);
    setBusyFollowUpId(fu.id);
    const responseNotes = (customResponseNotes ?? stageNotes[fu.id] ?? fuNotes ?? "").trim();
    try {
      const res = await fetch("/api/enquiries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "complete_followup",
          followUpId: fu.id,
          enquiryId: fu.enquiryId,
          followUpStage: fu.followUpStage,
          responseNotes,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        if (Array.isArray(data.enquiryFollowUps)) {
          mergeEnquiryFollowUps(data.enquiryFollowUps);
        } else if (Array.isArray(data.followUps)) {
          setFollowUps(data.followUps);
        } else {
          setFollowUps((prev) =>
            prev.map((f) =>
              f.id === fu.id
                ? {
                    ...f,
                    status: "Completed",
                    responseNotes: responseNotes || f.responseNotes,
                    notes: responseNotes || f.notes,
                  }
                : f
            )
          );
        }
        if (data.enquiry) {
          setEnquiries((prev) =>
            prev.map((e) => (e.id === data.enquiry.id ? data.enquiry : e))
          );
        }
        setStageNotes((prev) => ({ ...prev, [fu.id]: "" }));
        setFuNotes("");
        setActionToast(
          data.enquiry?.status === "Unconverted"
            ? "Completed 4th follow-up — enquiry moved to Unconverted list."
            : "Follow-up marked completed with response notes."
        );
      } else {
        setActionError(data.error || "Unable to complete follow-up");
      }
    } catch {
      setActionError("Network error while completing follow-up.");
    } finally {
      setBusyFollowUpId(null);
    }
  }

  async function handleConvertToAdmission(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setActionError(null);
    setActionToast(null);
    const matchedCourse =
      courses.find((c) => c.id === convCourseId) ||
      courses.find((c) => c.name === selected.courseInterest) ||
      courses[0];

    setBusyAction("convert");
    try {
      const res = await fetch("/api/admissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: convName.trim() || selected.prospectName,
          mobile: selected.mobile,
          email: convEmail || selected.email || "",
          address: convAddress || selected.address || "Madurai",
          courseId: matchedCourse.id,
          discount: Number(convDiscount || 0),
          initialPayment: Number(convPaid || 0),
          paymentMode: convMode,
          enquiryId: selected.id,
          notes: selected.notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || "Unable to convert enquiry");
        return;
      }
      setEnquiries((prev) =>
        prev.map((enq) =>
          enq.id === selected.id ? { ...enq, status: "Converted" } : enq
        )
      );
      setFollowUps((prev) =>
        prev.map((f) =>
          f.enquiryId === selected.id && f.status !== "Completed"
            ? { ...f, status: "Stopped" }
            : f
        )
      );
      setConvertOpen(false);
      setActionToast(
        `Converted ${selected.prospectName} to admission (Reg: ${formatMobileDisplay(data.student.registerNumber)}). Upcoming follow-ups stopped.`
      );
    } catch {
      setActionError("Network error while converting admission.");
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <CrmShell
      title="Enquiries & follow-ups"
      subtitle={`${formatDateDisplay(today)} · Prospect pipeline & reminders`}
      user={user}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search mobile or name..."
      dueEnquiryCount={dueCount}
    >
      {/* Hero Pipeline Banner */}
      <section className="rounded-md bg-gradient-to-r from-[#0B2E59] via-[#133C70] to-[#1B4F91] text-white p-gutter-lg shadow-sm flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-gutter-xs">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 border border-white/20 font-label text-label-sm text-white/90">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">conversion_path</span>
              4-Stage 3/6/9/12 Pipeline
            </span>
            <span className="font-body text-body-sm text-white/75">
              {conversionRate}% conversion rate
            </span>
          </div>
          <h2 className="font-headline text-headline-md text-white">
            Prospect &amp; follow-up pipeline
          </h2>
          <p className="font-body text-body-md text-white/80">
            Track new leads, complete scheduled reminders &amp; convert enquiries into student admissions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <div className="rounded bg-white/10 border border-white/15 px-gutter-md py-gutter-sm">
            <p className="font-label text-label-sm text-white/75">Total enquiries</p>
            <p className="font-headline text-headline-md text-white tabular-nums">{enquiries.length}</p>
          </div>
          <div className="rounded bg-white/10 border border-white/15 px-gutter-md py-gutter-sm">
            <p className="font-label text-label-sm text-white/75">Active hot leads</p>
            <p className="font-headline text-headline-md text-white tabular-nums">{hotLeadsCount}</p>
          </div>
          <div className="rounded bg-white/10 border border-white/15 px-gutter-md py-gutter-sm">
            <p className="font-label text-label-sm text-white/75">Converted</p>
            <p className="font-headline text-headline-md text-white tabular-nums">{convertedCount}</p>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded bg-white text-light-primary font-label text-label-md hover:bg-light-secondary-container shadow-sm transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">person_add</span>
            <span>Add enquiry</span>
          </button>
        </div>
      </section>

      {/* Quick-Action Cards */}
      <section aria-label="Quick actions" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-gutter-md items-stretch">
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="h-full text-left bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary shadow-sm hover:shadow-md hover:-translate-y-0.5 rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-state-change"
        >
          <span className="w-11 h-11 rounded-md bg-light-tertiary-container text-light-on-tertiary-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">person_add</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-light-on-surface">Add enquiry</p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Auto 3/6/9/12 follow-up</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilter("due")}
          className={`h-full text-left bg-light-surface-container-lowest shadow-sm hover:shadow-md hover:-translate-y-0.5 rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-state-change ${
            filter === "due"
              ? "border-2 border-light-primary ring-2 ring-light-primary/15"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">notifications_active</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              Due / Overdue ({dueCount})
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Yellow &amp; Red alerts</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilter("converted")}
          className={`h-full text-left bg-light-surface-container-lowest shadow-sm hover:shadow-md hover:-translate-y-0.5 rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-state-change ${
            filter === "converted"
              ? "border-2 border-light-primary ring-2 ring-light-primary/15"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">how_to_reg</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              Converted ({convertedCount})
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Enquiries admitted</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilter("unconverted")}
          className={`h-full text-left bg-light-surface-container-lowest shadow-sm hover:shadow-md hover:-translate-y-0.5 rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-state-change ${
            filter === "unconverted"
              ? "border-2 border-light-primary ring-2 ring-light-primary/15"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded-md bg-red-100 text-red-800 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">person_off</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              Unconverted ({unconvertedCount})
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">After 4 attempts</p>
          </div>
        </button>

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
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">list_alt</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              Show all ({enquiries.length})
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Full pipeline</p>
          </div>
        </button>
      </section>

      {addWarning && (
        <div role="status" className="p-gutter-sm rounded bg-warning-container text-on-warning-container font-label text-label-md">
          {addWarning}
        </div>
      )}

      {actionError && (
        <div role="alert" className="p-gutter-sm rounded bg-light-error-container text-light-on-error-container font-label text-label-md">
          {actionError}
        </div>
      )}

      {actionToast && (
        <div role="status" className="p-gutter-sm rounded bg-success-container text-on-success-container font-label text-label-md">
          {actionToast}
        </div>
      )}

      {/* Inline Add Enquiry Form */}
      {showAdd && (
        <section className="bg-light-surface-container-lowest border border-light-primary rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Enquiry details</h2>
            <button type="button" onClick={() => setShowAdd(false)} className="text-light-on-surface-variant hover:text-light-on-surface">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
            </button>
          </div>
          <form onSubmit={handleAddEnquiry} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-gutter-md items-end">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Name</span>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Full name"
                className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md text-light-on-surface"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Phone number</span>
              <input
                type="tel"
                required
                value={newMobile}
                onChange={(e) => setNewMobile(e.target.value)}
                placeholder="10-digit mobile"
                className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-md text-light-on-surface"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Email</span>
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="prospect@email.com"
                className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md text-light-on-surface"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Source Of Inquiry</span>
              <select
                value={newSource}
                onChange={(e) => setNewSource(e.target.value)}
                className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md text-light-on-surface"
              >
                <option value="Phone">Phone</option>
                <option value="Referral">Referral</option>
                <option value="Walk-in">Walk-in</option>
                <option value="Others">Others</option>
              </select>
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Address</span>
              <input
                type="text"
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
                placeholder="Area / Madurai"
                className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md text-light-on-surface"
              />
            </label>
            <div className="flex flex-col gap-gutter-xs">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Inquiry for</span>
                <select
                  value={newInquiryFor}
                  onChange={(e) => setNewInquiryFor(e.target.value as "Self" | "Others")}
                  className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md text-light-on-surface"
                >
                  <option value="Self">Self</option>
                  <option value="Others">Others</option>
                </select>
              </label>
              {newInquiryFor === "Others" && (
                <input
                  type="text"
                  required
                  value={newInquiryForOther}
                  onChange={(e) => setNewInquiryForOther(e.target.value)}
                  placeholder="Specify person / relationship"
                  aria-label="Specify inquiry for details"
                  className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md text-light-on-surface"
                />
              )}
            </div>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Inquiry Package</span>
              <select
                value={newCourse}
                onChange={(e) => setNewCourse(e.target.value)}
                className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md text-light-on-surface"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Inquiry type</span>
              <select
                value={newInquiryType}
                onChange={(e) => setNewInquiryType(e.target.value as "Hot" | "Cold" | "Warm")}
                className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md text-light-on-surface"
              >
                <option value="Hot">Hot</option>
                <option value="Warm">Warm</option>
                <option value="Cold">Cold</option>
              </select>
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Enquired Date</span>
              <input
                type="date"
                required
                value={newEnquiryDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setNewEnquiryDate(val);
                  if (val) setNewFuDate(addDaysIsoDate(val, 3));
                }}
                className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md text-light-on-surface"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                Follow Date (Auto Day 3)
              </span>
              <input
                type="date"
                readOnly
                value={newFuDate}
                className="rounded border border-light-outline-variant bg-light-surface-container font-body text-body-md text-light-on-surface-variant"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs sm:col-span-2 lg:col-span-4">
              <span className="font-label text-label-md text-light-on-surface">Remarks</span>
              <input
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Notes / remarks"
                className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md text-light-on-surface"
              />
            </label>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingAdd}
                className="w-full px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container disabled:opacity-60 whitespace-nowrap"
              >
                {savingAdd ? "Saving..." : "Save enquiry"}
              </button>
            </div>
          </form>
          {addError && <p className="font-label text-label-md text-light-error">{addError}</p>}
        </section>
      )}

      {/* Single-Box Follow-up Stage Viewer with Stage Dropdown */}
      {filter === "due" && (
        <section aria-label="Automated 3-day follow-up pipeline" className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                Automated 3-day follow-up pipeline
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Auto-scheduled at Day 3, Day 6, Day 9, and Day 12 ·{" "}
                <span className="text-emerald-700 font-label">Green = Completed</span> ·{" "}
                <span className="text-amber-700 font-label">Yellow = Due Today</span> ·{" "}
                <span className="text-red-700 font-label">Red = Overdue</span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <label className="flex items-center gap-gutter-xs">
                <span className="font-label text-label-sm text-light-on-surface-variant whitespace-nowrap">Follow-up stage:</span>
                <select
                  aria-label="Select follow-up stage"
                  value={selectedStage}
                  onChange={(e) => setSelectedStage(Number(e.target.value) as 1 | 2 | 3 | 4)}
                  className="rounded border border-light-outline-variant bg-light-surface-container-low font-label text-label-sm text-light-on-surface py-1.5 px-2.5"
                >
                  {PIPELINE_STAGES.map((col) => {
                    const count =
                      pipelineMode === "pending"
                        ? enquiries.filter(
                            (e) =>
                              e.status !== "Converted" &&
                              e.status !== "Not Interested" &&
                              e.status !== "Unconverted" &&
                              getActiveFollowUpForEnquiry(e.id)?.followUpStage === col.stage
                          ).length
                        : followUps.filter(
                            (f) => f.followUpStage === col.stage && f.status !== "Stopped"
                          ).length;
                    return (
                      <option key={col.stage} value={col.stage}>
                        {col.title} · {col.scheduleLabel} ({count})
                      </option>
                    );
                  })}
                </select>
              </label>
              <div className="flex items-center gap-gutter-xs rounded border border-light-outline-variant p-1 bg-light-surface-container-low">
                {(
                  [
                    { id: "pending", label: "Pending stage" },
                    { id: "all", label: "Include completed" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPipelineMode(opt.id)}
                    className={`px-gutter-sm py-1 rounded font-label text-label-sm transition-colors ${
                      pipelineMode === opt.id
                        ? "bg-light-primary text-light-on-primary"
                        : "text-light-on-surface-variant hover:bg-light-surface-container"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {(() => {
            const col = PIPELINE_STAGES.find((c) => c.stage === selectedStage) || PIPELINE_STAGES[0];
            const stageItems =
              pipelineMode === "pending"
                ? enquiries
                    .filter(
                      (e) =>
                        e.status !== "Converted" &&
                        e.status !== "Not Interested" &&
                        e.status !== "Unconverted"
                    )
                    .map((enq) => ({
                      enq,
                      fu: getActiveFollowUpForEnquiry(enq.id),
                    }))
                    .filter(
                      (item): item is { enq: Enquiry; fu: FollowUp } =>
                        Boolean(item.fu) && item.fu?.followUpStage === col.stage
                    )
                : followUps
                    .filter((f) => f.followUpStage === col.stage && f.status !== "Stopped")
                    .map((fu) => ({
                      enq: enquiries.find((e) => e.id === fu.enquiryId),
                      fu,
                    }))
                    .filter((item): item is { enq: Enquiry; fu: FollowUp } => Boolean(item.enq));

            return (
              <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-sm">
                <header className="flex items-center justify-between gap-gutter-xs pb-gutter-xs border-b border-light-outline-variant">
                  <div>
                    <h3 className="font-headline text-label-lg text-light-on-surface">{col.title}</h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant">{col.scheduleLabel}</p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container text-light-on-surface font-mono text-mono-sm tabular-nums">
                    {stageItems.length}
                  </span>
                </header>

                {stageItems.length === 0 ? (
                  <p className="font-body text-body-sm text-light-on-surface-variant py-gutter-md text-center">
                    No enquiries in {col.title}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-sm">
                    {stageItems.map(({ enq, fu }) => {
                      const colors = getFollowUpColorClasses(fu.status);
                      const isSelected = selected?.id === enq.id;
                      return (
                        <div
                          key={fu.id}
                          onClick={() => openEnquiryPopup(enq.id)}
                          className={`rounded border p-gutter-sm flex flex-col gap-gutter-xs cursor-pointer transition-all ${
                            colors.card
                          } ${isSelected ? "ring-2 ring-light-primary" : ""}`}
                        >
                          <div className="flex items-start justify-between gap-gutter-xs">
                            <div className="min-w-0">
                              <p className="font-label text-label-md text-light-on-surface truncate">
                                {enq.prospectName}
                              </p>
                              <p className="font-mono text-mono-sm text-light-primary tabular-nums">
                                {formatMobileDisplay(enq.mobile)}
                              </p>
                            </div>
                            <span className={`shrink-0 px-2 py-0.5 rounded-full font-label text-label-sm ${colors.badge}`}>
                              {fu.status}
                            </span>
                          </div>
                          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                            {enq.courseInterest} · Due {formatDateDisplay(fu.dueDate)}
                          </p>
                          {(fu.responseNotes || fu.status === "Completed") && (
                            <p className="font-body text-body-sm text-light-on-surface bg-white/70 rounded px-2 py-1">
                              {fu.responseNotes || fu.notes}
                            </p>
                          )}
                          {fu.status !== "Completed" && (
                            <div
                              className="flex flex-col gap-1 pt-1 border-t border-black/10 mt-auto"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type="text"
                                value={stageNotes[fu.id] ?? ""}
                                onChange={(e) =>
                                  setStageNotes((prev) => ({ ...prev, [fu.id]: e.target.value }))
                                }
                                placeholder="Customer response notes..."
                                className="rounded border border-light-outline-variant bg-white font-body text-body-sm px-2 py-1"
                              />
                              <button
                                type="button"
                                disabled={busyFollowUpId === fu.id}
                                onClick={() => handleCompleteFollowUp(fu)}
                                className="w-full py-1 rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container disabled:opacity-60"
                              >
                                {busyFollowUpId === fu.id ? "Completing..." : "Mark completed"}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}
        </section>
      )}

      {/* Enquiry Register Table */}
      <section className="w-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-sm overflow-hidden">
          <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant bg-light-surface-container-low/50 flex items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                {filter === "unconverted" ? "Unconverted enquiry list" : "Enquiry register"}
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Click a row to open the popup window to update follow-ups, close enquiry, or convert to admission
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-white border border-light-outline-variant font-label text-label-sm text-light-on-surface tabular-nums">
              {filtered.length} records
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Prospect &amp; mobile</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Course &amp; source</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Enquired / Stage</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Status</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filtered.map((enq) => {
                  const active = detailOpen && selected?.id === enq.id;
                  const visualFuStatus = getEnquiryVisualFollowUpStatus(enq);
                  const colors = getFollowUpColorClasses(visualFuStatus);
                  const activeStage = getActiveFollowUpForEnquiry(enq.id);
                  return (
                    <tr
                      key={enq.id}
                      onClick={() => openEnquiryPopup(enq.id)}
                      className={`cursor-pointer transition-colors duration-state-change ${
                        active
                          ? "bg-light-secondary-container/50 border-l-4 border-l-light-primary"
                          : "hover:bg-light-surface-container-low/75"
                      }`}
                    >
                      <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                        <div className="flex items-center gap-gutter-sm">
                          <div className="relative shrink-0">
                            <span
                              className={`w-9 h-9 rounded-full flex items-center justify-center font-label text-label-sm ${
                                active
                                  ? "bg-light-primary text-light-on-primary"
                                  : "bg-light-secondary-container text-light-primary"
                              }`}
                            >
                              {getInitials(enq.prospectName)}
                            </span>
                            <span
                              className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white ${colors.dot}`}
                              aria-hidden="true"
                            />
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <p className="font-label text-label-lg text-light-on-surface">{enq.prospectName}</p>
                              {enq.inquiryType && (
                                <span
                                  className={`px-1.5 py-0.2 rounded font-label text-[10px] leading-tight ${
                                    enq.inquiryType === "Hot"
                                      ? "bg-red-100 text-red-800"
                                      : enq.inquiryType === "Warm"
                                        ? "bg-amber-100 text-amber-800"
                                        : "bg-slate-100 text-slate-700"
                                  }`}
                                >
                                  {enq.inquiryType}
                                </span>
                              )}
                            </div>
                            <p className="font-mono text-mono-sm text-light-primary tabular-nums">
                              {formatMobileDisplay(enq.mobile)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                        <p className="font-body text-body-md font-medium text-light-on-surface">{enq.courseInterest}</p>
                        <p className="font-body text-body-sm text-light-on-surface-variant">{enq.source}</p>
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                        <p>{formatDateDisplay(enq.enquiryDate)}</p>
                        {activeStage && (
                          <p className="text-[12px]">
                            Stage {activeStage.followUpStage}/4 · {activeStage.status}
                          </p>
                        )}
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <StatusBadge
                          label={enq.status}
                          tone={
                            enq.status === "Converted"
                              ? "success"
                              : enq.status === "Follow-up Due"
                                ? "warning"
                                : enq.status === "Not Interested" || enq.status === "Unconverted"
                                  ? "error"
                                  : "info"
                          }
                        />
                      </td>
                      <td className="px-gutter-md py-gutter-sm text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEnquiryPopup(enq.id);
                          }}
                          className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded border border-light-outline-variant bg-white text-light-primary font-label text-label-sm hover:bg-light-secondary-container/40 transition-colors"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            edit_square
                          </span>
                          <span>Update</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-gutter-lg py-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
                      No enquiries match the selected filter or search.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
      </section>

      {/* Enquiry Update Popup Modal */}
      {detailOpen && selected && (
        <div
          className="animate-backdrop-fade fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-gutter-md"
          onClick={() => {
            setDetailOpen(false);
            setConvertOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={`Update enquiry for ${selected.prospectName}`}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop w-full max-w-2xl max-h-[90vh] bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Prospect Profile Header */}
            <header className="bg-gradient-to-r from-[#0B2E59] to-[#174680] text-white p-gutter-lg flex flex-col gap-gutter-sm shrink-0">
              <div className="flex items-start justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <span className="w-11 h-11 rounded-full bg-white/15 border border-white/25 text-white font-headline text-label-lg flex items-center justify-center shrink-0">
                    {getInitials(selected.prospectName)}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-gutter-xs">
                      <h2 className="font-headline text-headline-sm text-white truncate">
                        {selected.prospectName}
                      </h2>
                      {selected.inquiryType && (
                        <span
                          className={`px-2 py-0.5 rounded-full font-label text-label-sm ${
                            selected.inquiryType === "Hot"
                              ? "bg-red-500/90 text-white"
                              : selected.inquiryType === "Warm"
                                ? "bg-amber-400 text-amber-950"
                                : "bg-white/20 text-white"
                          }`}
                        >
                          {selected.inquiryType}
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-mono-md text-white/90 tabular-nums">
                      {formatMobileDisplay(selected.mobile)} · {selected.courseInterest}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-gutter-xs shrink-0">
                  <select
                    aria-label="Enquiry status"
                    value={selected.status}
                    onChange={(e) => handleStatusChange(e.target.value as EnquiryStatus)}
                    className="rounded border border-white/25 bg-white text-light-on-surface font-label text-label-sm py-1.5 shadow-sm shrink-0"
                  >
                    <option value="New">New</option>
                    <option value="Contacted">Contacted</option>
                    <option value="Follow-up Due">Follow-up Due</option>
                    <option value="Interested">Interested</option>
                    <option value="Converted">Converted</option>
                    <option value="Not Interested">Not Interested</option>
                    <option value="Unconverted">Unconverted</option>
                  </select>
                  <button
                    type="button"
                    aria-label="Close enquiry popup"
                    onClick={() => {
                      setDetailOpen(false);
                      setConvertOpen(false);
                    }}
                    className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-white/15 hover:bg-white/25 text-white transition-colors"
                  >
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                </div>
              </div>

              {(selected.email || selected.address || selected.inquiryFor || selected.source) && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {selected.source && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/15 text-white/90 font-body text-body-sm">
                      <span className="material-symbols-outlined text-[13px]" aria-hidden="true">campaign</span>
                      {selected.source}
                    </span>
                  )}
                  {selected.inquiryFor && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/15 text-white/90 font-body text-body-sm">
                      <span className="material-symbols-outlined text-[13px]" aria-hidden="true">person</span>
                      For: {selected.inquiryFor}
                    </span>
                  )}
                  {selected.email && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/15 text-white/90 font-body text-body-sm">
                      <span className="material-symbols-outlined text-[13px]" aria-hidden="true">mail</span>
                      {selected.email}
                    </span>
                  )}
                  {selected.address && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/15 text-white/90 font-body text-body-sm">
                      <span className="material-symbols-outlined text-[13px]" aria-hidden="true">location_on</span>
                      {selected.address}
                    </span>
                  )}
                </div>
              )}
            </header>

            <div className="p-gutter-lg overflow-y-auto flex-1 flex flex-col gap-gutter-md">
              {selected.notes && (
                <div className="flex items-start gap-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-sm">
                  <span className="material-symbols-outlined text-[16px] text-light-on-surface-variant mt-0.5" aria-hidden="true">
                    notes
                  </span>
                  <p className="font-body text-body-sm text-light-on-surface">
                    {selected.notes}
                  </p>
                </div>
              )}

              {/* Schedule Follow-up & Reminder */}
              <form onSubmit={handleScheduleFollowUp} className="flex flex-col gap-gutter-sm">
                <p className="font-headline text-label-lg text-light-on-surface">
                  Follow-up actions &amp; closure
                </p>
                <div className="grid grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-light-on-surface">Due date</span>
                    <input
                      type="date"
                      required
                      value={fuDate}
                      onChange={(e) => setFuDate(e.target.value)}
                      className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-light-on-surface">Due time</span>
                    <input
                      type="time"
                      value={fuTime}
                      onChange={(e) => setFuTime(e.target.value)}
                      className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                    />
                  </label>
                </div>
                <textarea
                  rows={2}
                  value={fuNotes}
                  onChange={(e) => setFuNotes(e.target.value)}
                  placeholder="Customer response notes / follow-up outcome..."
                  className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm text-light-on-surface"
                />
                <div className="grid grid-cols-2 gap-gutter-sm">
                  <button
                    type="submit"
                    disabled={busyAction === "schedule"}
                    className="inline-flex items-center justify-center gap-1.5 px-gutter-sm py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low disabled:opacity-50 transition-colors duration-state-change"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">bookmark_add</span>
                    <span>{busyAction === "schedule" ? "Saving..." : "Save follow-up"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyAction === "reminder"}
                    onClick={handleDispatchReminder}
                    className="inline-flex items-center justify-center gap-1.5 px-gutter-sm py-gutter-sm rounded border border-light-primary text-light-primary font-label text-label-md hover:bg-light-secondary-container/40 disabled:opacity-50 transition-colors duration-state-change"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">send</span>
                    <span>{busyAction === "reminder" ? "Sending..." : "Send reminder"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyAction === "status" || selected.status === "Converted" || selected.status === "Not Interested"}
                    onClick={() => handleStatusChange("Not Interested")}
                    className="inline-flex items-center justify-center gap-1.5 px-gutter-sm py-gutter-sm rounded border border-red-300 bg-red-50 text-red-800 font-label text-label-md hover:bg-red-100 disabled:opacity-50 transition-colors duration-state-change"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">cancel</span>
                    <span>{selected.status === "Not Interested" ? "Closed (Not Interested)" : "Close (Not Interested)"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={selected.status === "Converted"}
                    onClick={() => {
                      const matched = courses.find((c) => c.name === selected.courseInterest) || courses[0];
                      setConvName(selected.prospectName);
                      setConvAddress(selected.address || "Madurai");
                      setConvEmail(selected.email || "");
                      setConvCourseId(matched?.id || "");
                      setConvDiscount("0");
                      setConvertOpen(true);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-gutter-sm py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container disabled:opacity-50 shadow-sm transition-colors duration-state-change"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">school</span>
                    <span>{selected.status === "Converted" ? "Converted" : "Convert admission"}</span>
                  </button>
                </div>
              </form>

            {actionError && <p className="font-label text-label-md text-light-error">{actionError}</p>}
            {actionToast && <p className="font-label text-label-md text-success">{actionToast}</p>}

            {/* Convert to Admission inline modal card */}
            {convertOpen && (
              <form
                onSubmit={handleConvertToAdmission}
                className="border border-light-primary rounded p-gutter-md bg-light-surface-container-low flex flex-col gap-gutter-sm"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-headline text-label-lg text-light-on-surface">
                    Convert to student admission
                  </h3>
                  <button type="button" onClick={() => setConvertOpen(false)} className="text-light-on-surface-variant">
                    <span className="material-symbols-outlined text-[18px]">close</span>
                  </button>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Register no.: <strong className="font-mono">{formatMobileDisplay(selected.mobile)}</strong>
                </p>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm">Student Name</span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={convName}
                    onChange={(e) => setConvName(e.target.value)}
                    placeholder="Enter student full name"
                    className="rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                  />
                </label>
                <div className="grid grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm">Address</span>
                    <input
                      type="text"
                      required
                      value={convAddress}
                      onChange={(e) => setConvAddress(e.target.value)}
                      className="rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm">Email</span>
                    <input
                      type="email"
                      value={convEmail}
                      onChange={(e) => setConvEmail(e.target.value)}
                      placeholder="student@email.com"
                      className="rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm">Course Package</span>
                    <select
                      value={convCourseId}
                      onChange={(e) => setConvCourseId(e.target.value)}
                      className="rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                    >
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm">Discount (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={convDiscount}
                      onChange={(e) => setConvDiscount(e.target.value)}
                      className="rounded border border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-sm"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm">Initial fee paid (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={convPaid}
                      onChange={(e) => setConvPaid(e.target.value)}
                      className="rounded border border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-sm"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm">Payment mode</span>
                    <select
                      value={convMode}
                      onChange={(e) =>
                        setConvMode(
                          e.target.value as "UPI / GPay" | "Cash" | "Card" | "Bank Transfer"
                        )
                      }
                      className="rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                    >
                      <option>UPI / GPay</option>
                      <option>Cash</option>
                      <option>Card</option>
                      <option>Bank Transfer</option>
                    </select>
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={busyAction === "convert"}
                  className="w-full py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container disabled:opacity-50"
                >
                  {busyAction === "convert"
                    ? "Converting..."
                    : "Confirm admission & preserve enquiry history"}
                </button>
              </form>
            )}

            {/* Follow-up Timeline & Provider Delivery Logs */}
            <div className="border-t border-light-outline-variant pt-gutter-sm flex flex-col gap-gutter-xs">
              <p className="font-label text-label-md text-light-on-surface-variant">
                Complete follow-up history ({selectedFollowUps.length})
              </p>
              {selectedFollowUps.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">No follow-ups logged yet.</p>
              ) : (
                selectedFollowUps.map((f) => {
                  const colors = getFollowUpColorClasses(f.status);
                  return (
                    <div
                      key={f.id}
                      className={`flex flex-col gap-1 p-gutter-xs rounded border ${colors.card}`}
                    >
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <div className="min-w-0">
                          <p className="font-label text-label-sm text-light-on-surface truncate">
                            {f.templateName}
                          </p>
                          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                            {formatDateDisplay(f.dueDate)} · {f.dueTime}
                            {f.completedAt ? ` · Done ${formatDateDisplay(f.completedAt)}` : ""}
                          </p>
                        </div>
                        <span className={`shrink-0 px-2 py-0.5 rounded-full font-label text-label-sm ${colors.badge}`}>
                          {f.status}
                        </span>
                      </div>
                      {(f.responseNotes || f.notes) && (
                        <p className="font-body text-body-sm text-light-on-surface">
                          {f.responseNotes || f.notes}
                        </p>
                      )}
                      {f.status !== "Completed" && f.status !== "Stopped" && (
                        <div className="flex items-center gap-gutter-xs pt-1">
                          <input
                            type="text"
                            value={stageNotes[f.id] ?? ""}
                            onChange={(e) =>
                              setStageNotes((prev) => ({ ...prev, [f.id]: e.target.value }))
                            }
                            placeholder="Customer response note..."
                            className="flex-1 rounded border border-light-outline-variant bg-white font-body text-body-sm px-2 py-1"
                          />
                          <button
                            type="button"
                            disabled={busyFollowUpId === f.id}
                            onClick={() => handleCompleteFollowUp(f)}
                            className="shrink-0 px-gutter-xs py-1 rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container disabled:opacity-60"
                          >
                            {busyFollowUpId === f.id ? "Saving..." : "Complete"}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}

              {selectedLogs.length > 0 && (
                <>
                  <p className="font-label text-label-md text-light-on-surface-variant mt-gutter-xs">
                    Message delivery logs (provider status)
                  </p>
                  {selectedLogs.slice(0, 3).map((m) => (
                    <div key={m.id} className="p-gutter-xs rounded border border-light-outline-variant text-body-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-label text-label-sm uppercase">{m.channel} · {m.templateName}</span>
                        <StatusBadge
                          label={m.providerStatus}
                          tone={m.providerStatus === "delivered" ? "success" : m.providerStatus === "failed" ? "error" : "warning"}
                        />
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">{m.providerResponse}</p>
                    </div>
                  ))}
                </>
              )}
            </div>
            </div>
          </section>
        </div>
      )}
    </CrmShell>
  );
}
