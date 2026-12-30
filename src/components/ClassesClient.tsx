"use client";

import React, { useState } from "react";
import { CrmShell } from "@/components/CrmShell";
import { StatusBadge } from "@/components/StatusBadge";
import { SessionUser } from "@/lib/auth/session";
import {
  BookingStatus,
  ClassBooking,
  ClassType,
  StaffMember,
  Student,
  Vehicle,
} from "@/types/crm";
import { doTimeSlotsOverlap, formatDateDisplay, formatMobileDisplay } from "@/lib/format";

const TIME_SLOTS = [
  "08.00 am to 09.00 am",
  "09.00 am to 10.00 am",
  "10.00 am to 11.00 am",
  "11.00 am to 12.00 pm",
  "12.00 pm to 01.00 pm",
  "02.00 pm to 03.00 pm",
  "03.00 pm to 04.00 pm",
  "04.00 pm to 05.00 pm",
  "05.00 pm to 06.00 pm",
];

interface ClassesClientProps {
  user: SessionUser;
  today: string;
  initialBookings: ClassBooking[];
  students: Student[];
  tutors: StaffMember[];
  vehicles: Vehicle[];
}

export function ClassesClient({
  user,
  today,
  initialBookings,
  students,
  tutors,
  vehicles,
}: ClassesClientProps) {
  const [bookings, setBookings] = useState<ClassBooking[]>(initialBookings);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | ClassType>("all");
  const [tutorFilter, setTutorFilter] = useState<string>("all");
  const [viewScope, setViewScope] = useState<"all" | "specific">("all");
  const [dateFilter, setDateFilter] = useState<string>(today);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Booking form state
  const [studentId, setStudentId] = useState(students[0]?.id || "");
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>(
    students[0]?.id ? [students[0].id] : []
  );
  const [bookingDate, setBookingDate] = useState(today);
  const [classType, setClassType] = useState<ClassType>("onroad");
  const [sessionNumber, setSessionNumber] = useState<number>(1);
  const [timeSlot, setTimeSlot] = useState(TIME_SLOTS[0]);

  const maxClassesForType =
    classType === "onroad" ? 10 : classType === "simulator" ? 6 : 3;
  const [tutorStaffId, setTutorStaffId] = useState(tutors[0]?.id || "");
  const [vehicleId, setVehicleId] = useState(
    vehicles.find((v) => v.status === "Active")?.id || ""
  );
  const [locationLabel, setLocationLabel] = useState("Classroom A");
  const [remarks, setRemarks] = useState("");
  const [bookError, setBookError] = useState<string | null>(null);
  const [bookToast, setBookToast] = useState<string | null>(null);

  const findStudentSlotConflict = (
    targetStudentId: string,
    targetDate: string,
    targetSlot: string,
    bookingList: ClassBooking[] = bookings
  ) =>
    bookingList.find(
      (b) =>
        b.studentId === targetStudentId &&
        b.bookingDate === targetDate &&
        b.status === "Scheduled" &&
        doTimeSlotsOverlap(b.timeSlot, targetSlot)
    );

  const findTutorSlotConflict = (
    targetTutorId: string,
    targetDate: string,
    targetSlot: string,
    targetClassType: ClassType = classType,
    bookingList: ClassBooking[] = bookings
  ) =>
    bookingList.find(
      (b) =>
        b.tutorStaffId === targetTutorId &&
        b.bookingDate === targetDate &&
        b.status === "Scheduled" &&
        doTimeSlotsOverlap(b.timeSlot, targetSlot) &&
        (targetClassType === "theory" ? b.classType !== "theory" : true)
    );

  const countTutorTheoryStudents = (
    targetTutorId: string,
    targetDate: string,
    targetSlot: string,
    bookingList: ClassBooking[] = bookings
  ) =>
    bookingList.filter(
      (b) =>
        b.tutorStaffId === targetTutorId &&
        b.bookingDate === targetDate &&
        b.status === "Scheduled" &&
        b.classType === "theory" &&
        doTimeSlotsOverlap(b.timeSlot, targetSlot)
    ).length;

  const isTheoryBatch = classType === "theory";
  const currentStudentConflict = isTheoryBatch
    ? undefined
    : findStudentSlotConflict(studentId, bookingDate, timeSlot);
  const currentTutorConflict = findTutorSlotConflict(
    tutorStaffId,
    bookingDate,
    timeSlot,
    classType
  );
  const availableTheoryStudents = students.filter(
    (s) => !findStudentSlotConflict(s.id, bookingDate, timeSlot)
  );
  const validSelectedTheoryIds = selectedStudentIds.filter(
    (id) => !findStudentSlotConflict(id, bookingDate, timeSlot)
  );

  function syncAvailableSelection(
    nextStudentId: string,
    nextDate: string,
    currentSlot: string,
    currentTutorId: string,
    nextClassType: ClassType = classType,
    bookingList: ClassBooking[] = bookings
  ) {
    let resolvedSlot = currentSlot;
    if (
      nextClassType !== "theory" &&
      findStudentSlotConflict(nextStudentId, nextDate, resolvedSlot, bookingList)
    ) {
      const firstFreeSlot = TIME_SLOTS.find(
        (slot) => !findStudentSlotConflict(nextStudentId, nextDate, slot, bookingList)
      );
      if (firstFreeSlot) {
        resolvedSlot = firstFreeSlot;
        setTimeSlot(firstFreeSlot);
      }
    }

    if (nextClassType === "theory") {
      setSelectedStudentIds((prev) =>
        prev.filter((id) => !findStudentSlotConflict(id, nextDate, resolvedSlot, bookingList))
      );
    }

    if (
      findTutorSlotConflict(
        currentTutorId,
        nextDate,
        resolvedSlot,
        nextClassType,
        bookingList
      )
    ) {
      const firstFreeTutor = tutors.find(
        (t) =>
          !findTutorSlotConflict(t.id, nextDate, resolvedSlot, nextClassType, bookingList)
      );
      if (firstFreeTutor) {
        setTutorStaffId(firstFreeTutor.id);
      }
    }
  }

  const theoryCount = bookings.filter((b) => b.classType === "theory").length;
  const simCount = bookings.filter((b) => b.classType === "simulator").length;
  const onroadCount = bookings.filter((b) => b.classType === "onroad").length;

  const filtered = bookings
    .filter((b) => {
      const q = search.trim().toLowerCase();
      const matchesQ =
        !q ||
        b.studentName.toLowerCase().includes(q) ||
        b.registerNumber.includes(q) ||
        b.tutorName.toLowerCase().includes(q);
      if (!matchesQ) return false;
      if (typeFilter !== "all" && b.classType !== typeFilter) return false;
      if (tutorFilter !== "all" && b.tutorStaffId !== tutorFilter) return false;

      if (viewScope === "specific" && dateFilter) {
        return b.bookingDate === dateFilter;
      }
      return true;
    })
    .sort(
      (a, b) =>
        a.bookingDate.localeCompare(b.bookingDate) ||
        a.timeSlot.localeCompare(b.timeSlot)
    );

  async function handleBookSlot(e: React.FormEvent) {
    e.preventDefault();
    setBookError(null);
    setBookToast(null);
    if (isTheoryBatch) {
      if (validSelectedTheoryIds.length === 0) {
        setBookError("Select at least one available student for the Theory class.");
        return;
      }
    } else if (currentStudentConflict) {
      setBookError(
        `Student conflict: This student is already scheduled on ${formatDateDisplay(bookingDate)} (${currentStudentConflict.timeSlot}) for ${currentStudentConflict.classType} #${currentStudentConflict.sessionNumber}.`
      );
      return;
    }
    if (currentTutorConflict) {
      setBookError(
        `Tutor conflict: Selected tutor is already scheduled on ${formatDateDisplay(bookingDate)} (${currentTutorConflict.timeSlot}) with ${currentTutorConflict.studentName}.`
      );
      return;
    }
    const res = await fetch("/api/classes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: isTheoryBatch ? undefined : studentId,
        studentIds: isTheoryBatch ? validSelectedTheoryIds : undefined,
        bookingDate,
        timeSlot,
        classType,
        sessionNumber,
        tutorStaffId,
        vehicleId: classType === "onroad" ? vehicleId : undefined,
        locationLabel: classType === "onroad" ? undefined : locationLabel,
        remarks,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBookError(data.error || "Unable to book slot");
      return;
    }
    const created: ClassBooking[] = Array.isArray(data.bookings)
      ? data.bookings
      : data.booking
        ? [data.booking]
        : [];
    const nextBookings = [...created, ...bookings];
    setBookings(nextBookings);
    if (isTheoryBatch) {
      setSelectedStudentIds([]);
    }
    syncAvailableSelection(
      studentId,
      bookingDate,
      timeSlot,
      tutorStaffId,
      classType,
      nextBookings
    );
    setBookToast(
      created.length > 1
        ? `Booked ${classType} #${created[0].sessionNumber} for ${created.length} students.`
        : `Booked ${created[0].classType} #${created[0].sessionNumber} for ${created[0].studentName}.`
    );
    setRemarks("");
  }

  async function handleUpdateStatus(bookingId: string, status: BookingStatus) {
    const previousBooking = bookings.find((b) => b.id === bookingId);
    if (!previousBooking || previousBooking.status === status) return;
    setBookings((prev) =>
      prev.map((b) => (b.id === bookingId ? { ...b, status } : b))
    );
    try {
      const res = await fetch("/api/classes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId, status }),
      });
      const data = await res.json();
      if (res.ok && data.booking) {
        setBookings((prev) =>
          prev.map((b) => (b.id === bookingId ? data.booking : b))
        );
      } else {
        setBookings((prev) =>
          prev.map((b) => (b.id === bookingId ? previousBooking : b))
        );
      }
    } catch {
      setBookings((prev) =>
        prev.map((b) => (b.id === bookingId ? previousBooking : b))
      );
    }
  }

  return (
    <CrmShell
      title="Classes & calendar"
      subtitle={`${formatDateDisplay(today)} · Theory, simulator & on-road slots`}
      user={user}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search student or tutor..."
    >
      {/* Quick-Action Cards */}
      <section aria-label="Quick actions" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <button
          type="button"
          onClick={() => {
            setTypeFilter("all");
            setTutorFilter("all");
            setViewScope("all");
            document.getElementById("book-student")?.focus();
          }}
          className="h-full text-left bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary shadow-sm hover:shadow-md hover:-translate-y-0.5 rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-state-change"
        >
          <span className="w-11 h-11 rounded-md bg-light-tertiary-container text-light-on-tertiary-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">event_available</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-light-on-surface">Schedule Class</p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Assign tutor &amp; vehicle</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTypeFilter(typeFilter === "theory" ? "all" : "theory")}
          className={`h-full text-left bg-light-surface-container-lowest rounded-md p-gutter-md flex items-center gap-gutter-md transition-colors duration-state-change ${typeFilter === "theory" ? "border-2 border-light-primary" : "border border-light-outline-variant hover:border-light-primary"
            }`}
        >
          <span className="w-11 h-11 rounded bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">menu_book</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              Theory ({theoryCount})
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Classroom road rules</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTypeFilter(typeFilter === "simulator" ? "all" : "simulator")}
          className={`h-full text-left bg-light-surface-container-lowest rounded-md p-gutter-md flex items-center gap-gutter-md transition-colors duration-state-change ${typeFilter === "simulator" ? "border-2 border-light-primary" : "border border-light-outline-variant hover:border-light-primary"
            }`}
        >
          <span className="w-11 h-11 rounded bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">sports_esports</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              Simulator ({simCount})
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Cockpit bay sessions</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTypeFilter(typeFilter === "onroad" ? "all" : "onroad")}
          className={`h-full text-left bg-light-surface-container-lowest rounded-md p-gutter-md flex items-center gap-gutter-md transition-colors duration-state-change ${typeFilter === "onroad" ? "border-2 border-light-primary" : "border border-light-outline-variant hover:border-light-primary"
            }`}
        >
          <span className="w-11 h-11 rounded bg-success-container text-on-success-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">directions_car</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              On-road ({onroadCount})
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Dual-control fleet</p>
          </div>
        </button>
      </section>

      {/* Master-Detail: Schedule + Quick Booking Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <section className="lg:col-span-8 bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
          <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                {viewScope === "all" ? "All scheduled classes" : "Class schedule"}
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                {viewScope === "all" ? "All dates" : formatDateDisplay(dateFilter)} · Completing a session updates 3/6/10 course counts
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-gutter-xs">
              <div className="inline-flex rounded border border-light-outline-variant p-0.5 bg-light-surface-container-low">
                {(
                  [
                    { id: "all", label: "All dates" },
                    { id: "specific", label: "Specific date" },
                  ] as const
                ).map((scope) => (
                  <button
                    key={scope.id}
                    type="button"
                    onClick={() => setViewScope(scope.id)}
                    className={`px-gutter-sm py-1 rounded-sm font-label text-label-sm ${viewScope === scope.id
                      ? "bg-light-primary text-light-on-primary"
                      : "text-light-on-surface-variant"
                      }`}
                  >
                    {scope.label}
                  </button>
                ))}
              </div>
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setDateFilter(val);
                  if (val) {
                    setBookingDate(val);
                    setViewScope("specific");
                  } else {
                    setViewScope("all");
                  }
                }}
                aria-label="Filter date"
                className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm py-1"
              />
              <select
                value={tutorFilter}
                onChange={(e) => setTutorFilter(e.target.value)}
                aria-label="Filter by tutor"
                className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm py-1"
              >
                <option value="all">All tutors</option>
                {tutors.map((t) => (
                  <option key={t.id} value={t.id}>{t.fullName}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  setTypeFilter("all");
                  setTutorFilter("all");
                  setDateFilter(today);
                  setBookingDate(today);
                  setViewScope("all");
                }}
                className="px-gutter-sm py-1 rounded border border-light-outline-variant font-label text-label-sm text-light-primary hover:bg-light-surface-container"
              >
                Reset
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Date &amp; time</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Student</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Session</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Tutor &amp; vehicle</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Action / Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filtered.map((b) => (
                  <React.Fragment key={b.id}>
                    <tr className="hover:bg-light-surface-container-low">
                      <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                        <p className="font-body text-body-md text-light-on-surface tabular-nums">{b.timeSlot}</p>
                        <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                          {formatDateDisplay(b.bookingDate)}
                        </p>
                      </td>
                      <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                        <p className="font-label text-label-lg text-light-on-surface">{b.studentName}</p>
                        <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                          {formatMobileDisplay(b.registerNumber)}
                        </p>
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface whitespace-nowrap capitalize">
                        {b.classType} {String(b.sessionNumber).padStart(2, "0")}/{String(b.totalSessionsForType).padStart(2, "0")}
                      </td>
                      <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                        <p className="font-body text-body-md text-light-on-surface">{b.tutorName}</p>
                        <p className="font-mono text-mono-sm text-light-on-surface-variant">{b.vehicleLabel}</p>
                      </td>
                      <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                        <div className="flex items-center gap-gutter-xs">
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
                          {b.status === "Scheduled" && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleUpdateStatus(b.id, "Completed")}
                                className="px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container"
                              >
                                Complete
                              </button>
                              {user.role === "admin" && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateStatus(b.id, "Cancelled")}
                                  className="px-gutter-xs py-gutter-xs rounded border border-light-outline-variant font-label text-label-sm text-light-on-surface-variant hover:bg-light-surface-container"
                                >
                                  Cancel
                                </button>
                              )}
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedId(expandedId === b.id ? null : b.id)
                            }
                            aria-label="Toggle booking history"
                            className="p-1 text-light-on-surface-variant hover:text-light-primary"
                          >
                            <span className="material-symbols-outlined text-[18px]">history</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                    {expandedId === b.id && (
                      <tr className="bg-light-surface-container-low">
                        <td colSpan={5} className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                          <strong>Change history:</strong>{" "}
                          {b.history.length === 0
                            ? "Initial booking"
                            : b.history
                              .map(
                                (h) =>
                                  `${h.fromStatus} -> ${h.toStatus} (${h.by})`
                              )
                              .join(" · ")}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-gutter-md py-gutter-lg text-center font-body text-body-md text-light-on-surface-variant">
                      No sessions found for the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right 4 Cols: Book Class Form */}
        <section className="lg:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-sm overflow-hidden flex flex-col">
          <header className="bg-gradient-to-r from-[#0B2E59] to-[#174680] text-white p-gutter-lg">
            <h2 className="font-headline text-headline-sm text-white">
              Schedule Class
            </h2>
            <p className="font-body text-body-sm text-white/80">
              Assign student, type, tutor &amp; check time-slot conflicts
            </p>
          </header>
          <div className="p-gutter-lg flex flex-col gap-gutter-md">

          {user.role !== "admin" ? (
            <p className="font-body text-body-sm text-light-on-surface-variant bg-light-surface-container-low p-gutter-sm rounded">
              Only Admin accounts can create new bookings. Managers can view schedules and mark sessions completed.
            </p>
          ) : (
            <form onSubmit={handleBookSlot} className="flex flex-col gap-gutter-sm">
              {isTheoryBatch ? (
                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between gap-gutter-xs">
                    <span className="font-label text-label-md text-light-on-surface">
                      Students (Theory batch · {validSelectedTheoryIds.length} selected)
                    </span>
                    <div className="flex items-center gap-gutter-xs">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedStudentIds(availableTheoryStudents.map((s) => s.id))
                        }
                        className="font-label text-label-sm text-light-primary hover:underline"
                      >
                        Select all
                      </button>
                      {validSelectedTheoryIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedStudentIds([])}
                          className="font-label text-label-sm text-light-on-surface-variant hover:underline"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="max-h-40 overflow-y-auto rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-xs flex flex-col gap-1">
                    {students.length === 0 ? (
                      <p className="font-body text-body-sm text-light-on-surface-variant p-1">
                        No students registered yet.
                      </p>
                    ) : (
                      students.map((s) => {
                        const conflict = findStudentSlotConflict(s.id, bookingDate, timeSlot);
                        const checked =
                          !conflict && validSelectedTheoryIds.includes(s.id);
                        return (
                          <label
                            key={s.id}
                            className={`flex items-center justify-between gap-gutter-xs rounded px-gutter-xs py-1 text-body-sm ${conflict
                                ? "opacity-50 cursor-not-allowed"
                                : "hover:bg-light-surface-container cursor-pointer"
                              }`}
                          >
                            <span className="flex items-center gap-gutter-xs min-w-0">
                              <input
                                type="checkbox"
                                disabled={Boolean(conflict)}
                                checked={checked}
                                onChange={(e) => {
                                  const isChecked = e.target.checked;
                                  setSelectedStudentIds((prev) =>
                                    isChecked
                                      ? Array.from(new Set([...prev, s.id]))
                                      : prev.filter((id) => id !== s.id)
                                  );
                                }}
                                className="rounded border-light-outline-variant text-light-primary"
                              />
                              <span className="font-body text-light-on-surface truncate">
                                {s.fullName}
                              </span>
                            </span>
                            <span className="font-mono text-mono-sm text-light-on-surface-variant shrink-0">
                              {conflict
                                ? "Busy"
                                : formatMobileDisplay(s.registerNumber)}
                            </span>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : (
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">Student</span>
                  <select
                    id="book-student"
                    value={studentId}
                    onChange={(e) => {
                      const nextStudent = e.target.value;
                      setStudentId(nextStudent);
                      syncAvailableSelection(
                        nextStudent,
                        bookingDate,
                        timeSlot,
                        tutorStaffId,
                        classType
                      );
                    }}
                    className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md text-light-on-surface"
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({formatMobileDisplay(s.registerNumber)})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="grid grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">Date</span>
                  <input
                    type="date"
                    required
                    value={bookingDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBookingDate(val);
                      if (val) {
                        setDateFilter(val);
                        syncAvailableSelection(
                          studentId,
                          val,
                          timeSlot,
                          tutorStaffId,
                          classType
                        );
                      }
                    }}
                    className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">Session type</span>
                  <select
                    value={classType}
                    onChange={(e) => {
                      const nextType = e.target.value as ClassType;
                      const nextMax = nextType === "onroad" ? 10 : nextType === "simulator" ? 6 : 3;
                      setClassType(nextType);
                      setSessionNumber((prev) => Math.min(prev, nextMax));
                      if (nextType === "theory" && studentId) {
                        setSelectedStudentIds((prev) =>
                          prev.length > 0 ? prev : [studentId]
                        );
                      }
                      syncAvailableSelection(
                        studentId,
                        bookingDate,
                        timeSlot,
                        tutorStaffId,
                        nextType
                      );
                    }}
                    className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                  >
                    <option value="onroad">On-road class</option>
                    <option value="simulator">Simulator class</option>
                    <option value="theory">Theory class</option>
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Class</span>
                <select
                  value={Math.min(sessionNumber, maxClassesForType)}
                  onChange={(e) => setSessionNumber(Number(e.target.value))}
                  className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md text-light-on-surface"
                >
                  {Array.from({ length: maxClassesForType }, (_, idx) => idx + 1).map((num) => (
                    <option key={num} value={num}>
                      Class {num}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Time slot</span>
                <select
                  value={timeSlot}
                  onChange={(e) => {
                    const nextSlot = e.target.value;
                    setTimeSlot(nextSlot);
                    syncAvailableSelection(
                      studentId,
                      bookingDate,
                      nextSlot,
                      tutorStaffId,
                      classType
                    );
                  }}
                  className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md text-light-on-surface"
                >
                  {TIME_SLOTS.map((slot) => {
                    const studentConflict = isTheoryBatch
                      ? undefined
                      : findStudentSlotConflict(studentId, bookingDate, slot);
                    const tutorConflict = findTutorSlotConflict(
                      tutorStaffId,
                      bookingDate,
                      slot,
                      classType
                    );
                    return (
                      <option
                        key={slot}
                        value={slot}
                        disabled={Boolean(studentConflict)}
                      >
                        {studentConflict
                          ? `${slot} (Student already scheduled)`
                          : tutorConflict
                            ? `${slot} (Selected tutor busy)`
                            : slot}
                      </option>
                    );
                  })}
                </select>
                {currentStudentConflict && (
                  <span className="font-body text-body-sm text-light-error">
                    Student is already scheduled in this 1-hour slot ({currentStudentConflict.classType} #{currentStudentConflict.sessionNumber}). Choose another time slot.
                  </span>
                )}
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Tutor</span>
                <select
                  value={tutorStaffId}
                  onChange={(e) => setTutorStaffId(e.target.value)}
                  className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md text-light-on-surface"
                >
                  {tutors.map((t) => {
                    const tutorBusy = findTutorSlotConflict(
                      t.id,
                      bookingDate,
                      timeSlot,
                      classType
                    );
                    const theoryBatchCount = isTheoryBatch
                      ? countTutorTheoryStudents(t.id, bookingDate, timeSlot)
                      : 0;
                    return (
                      <option key={t.id} value={t.id} disabled={Boolean(tutorBusy)}>
                        {tutorBusy
                          ? `${t.fullName} (Already scheduled)`
                          : theoryBatchCount > 0
                            ? `${t.fullName} (Theory: ${theoryBatchCount} scheduled)`
                            : t.fullName}
                      </option>
                    );
                  })}
                </select>
                {currentTutorConflict && (
                  <span className="font-body text-body-sm text-light-error">
                    Selected tutor is already scheduled in this 1-hour slot ({currentTutorConflict.studentName}). Choose another tutor or time slot.
                  </span>
                )}
              </label>

              {classType === "onroad" ? (
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">Training vehicle</span>
                  <select
                    value={vehicleId}
                    onChange={(e) => setVehicleId(e.target.value)}
                    className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-sm text-light-on-surface"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.registrationNumber} · {v.model} ({v.status})
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">Room / Bay</span>
                  <input
                    type="text"
                    value={locationLabel}
                    onChange={(e) => setLocationLabel(e.target.value)}
                    placeholder={classType === "theory" ? "Classroom A" : "Bay 01 · LMV Sim"}
                    className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md"
                  />
                </label>
              )}

              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Session focus / remarks (optional)"
                className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
              />

              <button
                type="submit"
                className="w-full py-gutter-sm px-gutter-md rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change"
              >
                Confirm booking
              </button>

              {bookError && (
                <div role="alert" className="p-gutter-sm rounded bg-light-error-container text-light-on-error-container font-body text-body-sm">
                  {bookError}
                </div>
              )}
              {bookToast && (
                <p role="status" className="font-label text-label-md text-success">
                  {bookToast}
                </p>
              )}
            </form>
          )}
          </div>
        </section>
      </div>
    </CrmShell>
  );
}
