"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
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
import {
  addDaysIsoDate,
  doTimeSlotsOverlap,
  formatDateDisplay,
  formatMobileDisplay,
  getCurrentIstDateAndMinutes,
  isClassSlotInPast,
} from "@/lib/format";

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
  const router = useRouter();
  const [bookings, setBookings] = useState<ClassBooking[]>(initialBookings);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | ClassType>("all");
  const [tutorFilter, setTutorFilter] = useState<string>("all");
  const [viewScope, setViewScope] = useState<"all" | "specific">("all");
  const [dateFilter, setDateFilter] = useState<string>(today);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  // Reschedule modal state
  const [rescheduleBooking, setRescheduleBooking] = useState<ClassBooking | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(today);
  const [rescheduleSlot, setRescheduleSlot] = useState(TIME_SLOTS[0]);
  const [rescheduleTutorId, setRescheduleTutorId] = useState("");
  const [rescheduleVehicleId, setRescheduleVehicleId] = useState("");
  const [rescheduleLocation, setRescheduleLocation] = useState("");
  const [rescheduleRemarks, setRescheduleRemarks] = useState("");
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);
  const [rescheduling, setRescheduling] = useState(false);

  useEffect(() => {
    setBookings(initialBookings);
  }, [initialBookings]);

  useEffect(() => {
    if (!scheduleOpen && !rescheduleBooking) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setScheduleOpen(false);
        setRescheduleBooking(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [scheduleOpen, rescheduleBooking]);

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

  const isActiveBooking = (b: ClassBooking) =>
    b.status === "Scheduled" || b.status === "Rescheduled";

  const findStudentSlotConflict = (
    targetStudentId: string,
    targetDate: string,
    targetSlot: string,
    bookingList: ClassBooking[] = bookings,
    excludeBookingId?: string
  ) =>
    bookingList.find(
      (b) =>
        b.id !== excludeBookingId &&
        b.studentId === targetStudentId &&
        b.bookingDate === targetDate &&
        isActiveBooking(b) &&
        doTimeSlotsOverlap(b.timeSlot, targetSlot)
    );

  const findTutorSlotConflict = (
    targetTutorId: string,
    targetDate: string,
    targetSlot: string,
    targetClassType: ClassType = classType,
    bookingList: ClassBooking[] = bookings,
    excludeBookingId?: string
  ) =>
    bookingList.find(
      (b) =>
        b.id !== excludeBookingId &&
        b.tutorStaffId === targetTutorId &&
        b.bookingDate === targetDate &&
        isActiveBooking(b) &&
        doTimeSlotsOverlap(b.timeSlot, targetSlot) &&
        (targetClassType === "theory" ? b.classType !== "theory" : true)
    );

  const findVehicleSlotConflict = (
    targetVehicleId: string,
    targetDate: string,
    targetSlot: string,
    bookingList: ClassBooking[] = bookings,
    excludeBookingId?: string
  ) =>
    bookingList.find(
      (b) =>
        b.id !== excludeBookingId &&
        b.classType === "onroad" &&
        b.vehicleId === targetVehicleId &&
        b.bookingDate === targetDate &&
        isActiveBooking(b) &&
        doTimeSlotsOverlap(b.timeSlot, targetSlot)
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
        isActiveBooking(b) &&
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
  const currentVehicleConflict =
    classType === "onroad" && vehicleId
      ? findVehicleSlotConflict(vehicleId, bookingDate, timeSlot)
      : undefined;
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const currentIst = getCurrentIstDateAndMinutes(new Date(nowMs));
  const minBookableDate = currentIst.date;
  const isSlotPast = (date: string, slot: string) =>
    isClassSlotInPast(date, slot, new Date(nowMs));
  const isSelectedBookingSlotPast = isSlotPast(bookingDate, timeSlot);
  const isSelectedRescheduleSlotPast = rescheduleBooking
    ? isSlotPast(rescheduleDate, rescheduleSlot)
    : false;

  const currentVehicleObj = vehicles.find((v) => v.id === vehicleId);
  const currentVehicleInService =
    classType === "onroad" && currentVehicleObj?.status === "In service";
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
    bookingList: ClassBooking[] = bookings,
    currentVehicleId: string = vehicleId
  ) {
    let resolvedSlot = currentSlot;
    if (
      isSlotPast(nextDate, resolvedSlot) ||
      (nextClassType !== "theory" &&
        findStudentSlotConflict(nextStudentId, nextDate, resolvedSlot, bookingList))
    ) {
      const firstFreeSlot = TIME_SLOTS.find(
        (slot) =>
          !isSlotPast(nextDate, slot) &&
          (nextClassType === "theory" ||
            !findStudentSlotConflict(nextStudentId, nextDate, slot, bookingList))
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

    if (nextClassType === "onroad") {
      const selectedVeh = vehicles.find((v) => v.id === currentVehicleId);
      const vehBusy =
        !selectedVeh ||
        selectedVeh.status === "In service" ||
        Boolean(
          findVehicleSlotConflict(
            currentVehicleId,
            nextDate,
            resolvedSlot,
            bookingList
          )
        );
      if (vehBusy) {
        const firstFreeVehicle = vehicles.find(
          (v) =>
            v.status === "Active" &&
            !findVehicleSlotConflict(v.id, nextDate, resolvedSlot, bookingList)
        );
        if (firstFreeVehicle) {
          setVehicleId(firstFreeVehicle.id);
        }
      }
    }
  }

  function openScheduleModal(prefillSlot?: string, targetDate?: string) {
    setBookError(null);
    if (prefillSlot && targetDate && isSlotPast(targetDate, prefillSlot)) {
      return;
    }
    let effectiveDate = targetDate || bookingDate;
    if (effectiveDate < minBookableDate) {
      effectiveDate = minBookableDate;
    }
    let effectiveSlot = prefillSlot || timeSlot;
    if (isSlotPast(effectiveDate, effectiveSlot)) {
      const nextFutureSlot = TIME_SLOTS.find((s) => !isSlotPast(effectiveDate, s));
      if (nextFutureSlot) {
        effectiveSlot = nextFutureSlot;
      } else {
        effectiveDate = addDaysIsoDate(effectiveDate, 1);
        effectiveSlot = TIME_SLOTS[0];
      }
    }
    setBookingDate(effectiveDate);
    setTimeSlot(effectiveSlot);
    syncAvailableSelection(
      studentId,
      effectiveDate,
      effectiveSlot,
      tutorStaffId,
      classType
    );
    setScheduleOpen(true);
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
    if (isSlotPast(bookingDate, timeSlot)) {
      setBookError(
        `Cannot book a past or elapsed time slot (${formatDateDisplay(bookingDate)} · ${timeSlot}). Please select an upcoming future date and time slot.`
      );
      return;
    }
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
    if (currentVehicleInService) {
      setBookError(
        `Vehicle unavailable: ${currentVehicleObj?.registrationNumber || "Selected vehicle"} is marked In service.`
      );
      return;
    }
    if (currentVehicleConflict) {
      setBookError(
        `Vehicle conflict: Selected vehicle is already booked on ${formatDateDisplay(bookingDate)} (${currentVehicleConflict.timeSlot}) with ${currentVehicleConflict.studentName}.`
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
    setScheduleOpen(false);
    router.refresh();
  }

  function openRescheduleModal(b: ClassBooking) {
    setRescheduleBooking(b);
    let nextDate = b.bookingDate < minBookableDate ? minBookableDate : b.bookingDate;
    let nextSlot = b.timeSlot;
    if (isSlotPast(nextDate, nextSlot)) {
      const nextFutureSlot = TIME_SLOTS.find((s) => !isSlotPast(nextDate, s));
      if (nextFutureSlot) {
        nextSlot = nextFutureSlot;
      } else {
        nextDate = addDaysIsoDate(nextDate, 1);
        nextSlot = TIME_SLOTS[0];
      }
    }
    setRescheduleDate(nextDate);
    setRescheduleSlot(nextSlot);
    setRescheduleTutorId(b.tutorStaffId || tutors[0]?.id || "");
    setRescheduleVehicleId(
      b.vehicleId || vehicles.find((v) => v.status === "Active")?.id || ""
    );
    setRescheduleLocation(
      b.classType === "onroad" ? "" : b.vehicleLabel || "Classroom A"
    );
    setRescheduleRemarks("");
    setRescheduleError(null);
  }

  async function handleRescheduleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!rescheduleBooking) return;
    setRescheduleError(null);

    if (isSlotPast(rescheduleDate, rescheduleSlot)) {
      setRescheduleError(
        `Cannot reschedule to a past or elapsed time slot (${formatDateDisplay(rescheduleDate)} · ${rescheduleSlot}). Please select an upcoming future slot.`
      );
      return;
    }

    const stuConflict = findStudentSlotConflict(
      rescheduleBooking.studentId,
      rescheduleDate,
      rescheduleSlot,
      bookings,
      rescheduleBooking.id
    );
    if (stuConflict) {
      setRescheduleError(
        `Student conflict: ${rescheduleBooking.studentName} is already scheduled on ${formatDateDisplay(rescheduleDate)} (${stuConflict.timeSlot}).`
      );
      return;
    }

    const tutConflict = findTutorSlotConflict(
      rescheduleTutorId,
      rescheduleDate,
      rescheduleSlot,
      rescheduleBooking.classType,
      bookings,
      rescheduleBooking.id
    );
    if (tutConflict) {
      setRescheduleError(
        `Tutor conflict: Selected tutor is already scheduled on ${formatDateDisplay(rescheduleDate)} (${tutConflict.timeSlot}) with ${tutConflict.studentName}.`
      );
      return;
    }

    if (rescheduleBooking.classType === "onroad" && rescheduleVehicleId) {
      const vehObj = vehicles.find((v) => v.id === rescheduleVehicleId);
      if (vehObj?.status === "In service") {
        setRescheduleError(
          `Vehicle unavailable: ${vehObj.registrationNumber} is marked In service.`
        );
        return;
      }
      const vehConflict = findVehicleSlotConflict(
        rescheduleVehicleId,
        rescheduleDate,
        rescheduleSlot,
        bookings,
        rescheduleBooking.id
      );
      if (vehConflict) {
        setRescheduleError(
          `Vehicle conflict: Selected vehicle is already booked on ${formatDateDisplay(rescheduleDate)} (${vehConflict.timeSlot}) with ${vehConflict.studentName}.`
        );
        return;
      }
    }

    setRescheduling(true);
    try {
      const res = await fetch("/api/classes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: rescheduleBooking.id,
          status: "Rescheduled",
          bookingDate: rescheduleDate,
          timeSlot: rescheduleSlot,
          tutorStaffId: rescheduleTutorId,
          vehicleId:
            rescheduleBooking.classType === "onroad"
              ? rescheduleVehicleId
              : undefined,
          locationLabel:
            rescheduleBooking.classType === "onroad"
              ? undefined
              : rescheduleLocation,
          remarks: rescheduleRemarks,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.booking) {
        setRescheduleError(data.error || "Unable to reschedule class.");
        return;
      }
      setBookings((prev) =>
        prev.map((item) =>
          item.id === rescheduleBooking.id ? data.booking : item
        )
      );
      setBookToast(
        `Rescheduled ${data.booking.studentName}'s ${data.booking.classType} slot to ${formatDateDisplay(data.booking.bookingDate)} (${data.booking.timeSlot}).`
      );
      setRescheduleBooking(null);
      router.refresh();
    } catch {
      setRescheduleError("Network error while rescheduling class.");
    } finally {
      setRescheduling(false);
    }
  }

  async function handleUpdateStatus(bookingId: string, status: BookingStatus) {
    if (busyBookingId === bookingId) return;
    const previousBookings = bookings;
    const targetBooking = bookings.find((b) => b.id === bookingId);
    if (!targetBooking || targetBooking.status === status) return;
    setStatusError(null);
    setBusyBookingId(bookingId);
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
        setBookToast(
          status === "Cancelled"
            ? `Cancelled ${data.booking.studentName}'s ${data.booking.classType} slot (${data.booking.timeSlot}).`
            : `Marked ${data.booking.studentName}'s ${data.booking.classType} session as ${status}.`
        );
        router.refresh();
      } else {
        setBookings(previousBookings);
        setStatusError(data.error || "Unable to update class status.");
      }
    } catch {
      setBookings(previousBookings);
      setStatusError("Network error while updating class status.");
    } finally {
      setBusyBookingId(null);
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
          onClick={() => openScheduleModal()}
          style={{ animationDelay: "0ms" }}
          className="animate-fade-slide-up h-full text-left bg-gradient-to-br from-[#0B2E59] to-[#174680] text-white shadow-sm hover:shadow-lg hover:-translate-y-1 active:scale-[0.99] rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-200"
        >
          <span className="w-11 h-11 rounded-md bg-white/15 border border-white/25 text-white flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">event_available</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-white">Schedule Class</p>
            <p className="font-body text-body-sm text-white/80">
              {(user.role === "admin" || user.role === "manager") ? "Open booking popup" : "Admin booking only"}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTypeFilter(typeFilter === "theory" ? "all" : "theory")}
          style={{ animationDelay: "60ms" }}
          className={`animate-fade-slide-up h-full text-left bg-light-surface-container-lowest rounded-md p-gutter-md flex items-center gap-gutter-md shadow-sm hover:shadow-md hover:-translate-y-1 active:scale-[0.99] transition-all duration-200 ${typeFilter === "theory" ? "border-2 border-light-primary ring-2 ring-light-primary/15" : "border border-light-outline-variant hover:border-light-primary"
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
          style={{ animationDelay: "120ms" }}
          className={`animate-fade-slide-up h-full text-left bg-light-surface-container-lowest rounded-md p-gutter-md flex items-center gap-gutter-md shadow-sm hover:shadow-md hover:-translate-y-1 active:scale-[0.99] transition-all duration-200 ${typeFilter === "simulator" ? "border-2 border-light-primary ring-2 ring-light-primary/15" : "border border-light-outline-variant hover:border-light-primary"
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
          style={{ animationDelay: "180ms" }}
          className={`animate-fade-slide-up h-full text-left bg-light-surface-container-lowest rounded-md p-gutter-md flex items-center gap-gutter-md shadow-sm hover:shadow-md hover:-translate-y-1 active:scale-[0.99] transition-all duration-200 ${typeFilter === "onroad" ? "border-2 border-light-primary ring-2 ring-light-primary/15" : "border border-light-outline-variant hover:border-light-primary"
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

      {statusError && (
        <p
          role="alert"
          className="animate-fade-slide-up rounded border border-red-300 bg-red-50 px-gutter-md py-gutter-sm font-label text-label-md text-red-900"
        >
          {statusError}
        </p>
      )}
      {bookToast && (
        <p
          role="status"
          className="animate-fade-slide-up rounded border border-emerald-300 bg-emerald-50 px-gutter-md py-gutter-sm font-label text-label-md text-emerald-900"
        >
          {bookToast}
        </p>
      )}

      {/* Interactive Daily Time-Slot Board */}
      <section
        aria-label="Hourly slot overview"
        style={{ animationDelay: "100ms" }}
        className="animate-fade-slide-up bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md shadow-sm flex flex-col gap-gutter-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-label-lg text-light-on-surface">
              Hourly slot overview · {formatDateDisplay(dateFilter || today)}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {(user.role === "admin" || user.role === "manager")
                ? "Choose a date and click any time slot to schedule a class immediately"
                : "Choose a date to inspect live hourly session occupancy"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-xs">
            <label className="inline-flex items-center gap-1.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Date
              </span>
              <input
                type="date"
                aria-label="Choose hourly slot overview date"
                value={dateFilter || today}
                onChange={(e) => {
                  const val = e.target.value || today;
                  setDateFilter(val);
                  setBookingDate(val);
                }}
                className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm py-1 px-2 text-light-on-surface"
              />
            </label>
            {(dateFilter || today) !== today && (
              <button
                type="button"
                onClick={() => {
                  setDateFilter(today);
                  setBookingDate(today);
                }}
                className="px-2.5 py-1 rounded border border-light-outline-variant font-label text-label-sm text-light-primary hover:bg-light-surface-container transition-colors"
              >
                Today
              </button>
            )}
            <span className="px-2.5 py-1 rounded-full bg-light-surface-container font-label text-label-sm text-light-on-surface-variant tabular-nums">
              {TIME_SLOTS.length} hourly slots · 08:00 AM – 06:00 PM
            </span>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-gutter-xs">
          {TIME_SLOTS.map((slot) => {
            const targetDate = dateFilter || today;
            const pastSlot = isSlotPast(targetDate, slot);
            const slotBookings = bookings.filter(
              (b) =>
                b.bookingDate === targetDate &&
                isActiveBooking(b) &&
                doTimeSlotsOverlap(b.timeSlot, slot)
            );
            const hasActive = slotBookings.length > 0;
            const shortLabel = slot.replace(" to ", " – ");
            return (
              <button
                key={slot}
                type="button"
                disabled={pastSlot}
                title={pastSlot ? "This time slot has already elapsed" : undefined}
                onClick={() => {
                  if (pastSlot) return;
                  if ((user.role === "admin" || user.role === "manager")) {
                    openScheduleModal(slot, targetDate);
                  } else {
                    setViewScope("specific");
                    setDateFilter(targetDate);
                  }
                }}
                className={`group rounded border p-gutter-sm text-left flex flex-col justify-between gap-1.5 transition-all duration-200 ${
                  pastSlot
                    ? "border-slate-200 bg-slate-100/80 opacity-60 cursor-not-allowed"
                    : hasActive
                      ? "border-light-primary/40 bg-light-secondary-container/45 hover:border-light-primary hover:-translate-y-0.5 hover:shadow-sm"
                      : "border-light-outline-variant bg-light-surface-container-low/60 hover:bg-white hover:border-light-primary hover:-translate-y-0.5 hover:shadow-sm"
                }`}
              >
                <span className="font-mono text-[11px] font-medium text-light-on-surface leading-snug">
                  {shortLabel}
                </span>
                <span
                  className={`inline-flex items-center gap-1 self-start px-2 py-0.5 rounded-full font-label text-[11px] ${
                    pastSlot
                      ? "bg-slate-200 text-slate-600"
                      : hasActive
                        ? "bg-light-primary text-light-on-primary"
                        : "bg-white text-light-on-surface-variant border border-light-outline-variant group-hover:border-light-primary group-hover:text-light-primary"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      pastSlot
                        ? "bg-slate-400"
                        : hasActive
                          ? "bg-emerald-300"
                          : "bg-slate-400 group-hover:bg-light-primary"
                    }`}
                  />
                  {pastSlot
                    ? hasActive
                      ? `Elapsed · ${slotBookings.length}`
                      : "Elapsed"
                    : hasActive
                      ? `${slotBookings.length} booked`
                      : "Available"}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Full-Width Class Schedule Table */}
      <section
        style={{ animationDelay: "160ms" }}
        className="animate-fade-slide-up w-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-sm overflow-hidden"
      >
          <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant bg-light-surface-container-low/50 flex flex-wrap items-center justify-between gap-gutter-sm">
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
                    className={`px-gutter-sm py-1 rounded-sm font-label text-label-sm transition-colors ${viewScope === scope.id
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
              {(user.role === "admin" || user.role === "manager") && (
                <button
                  type="button"
                  onClick={() => openScheduleModal()}
                  className="inline-flex items-center gap-1 px-gutter-md py-1 rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container transition-colors whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">add</span>
                  <span>Schedule Class</span>
                </button>
              )}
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
                    <tr className="hover:bg-light-surface-container-low transition-colors duration-state-change">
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
                          {(b.status === "Scheduled" || b.status === "Rescheduled") && (
                            <>
                              <button
                                type="button"
                                disabled={busyBookingId === b.id}
                                onClick={() => handleUpdateStatus(b.id, "Completed")}
                                className="px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container disabled:opacity-50 transition-colors"
                              >
                                Complete
                              </button>
                              <button
                                type="button"
                                disabled={busyBookingId === b.id}
                                onClick={() => openRescheduleModal(b)}
                                className="px-gutter-sm py-gutter-xs rounded border border-light-primary/40 bg-light-secondary-container/40 text-light-primary font-label text-label-sm hover:bg-light-secondary-container disabled:opacity-50 transition-colors"
                              >
                                Reschedule
                              </button>
                              {(user.role === "admin" || user.role === "manager") && (
                                <button
                                  type="button"
                                  disabled={busyBookingId === b.id}
                                  onClick={() => handleUpdateStatus(b.id, "Cancelled")}
                                  className="px-gutter-xs py-gutter-xs rounded border border-red-300 bg-red-50 text-red-800 font-label text-label-sm hover:bg-red-100 disabled:opacity-50 transition-colors"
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
                            className="p-1 text-light-on-surface-variant hover:text-light-primary transition-colors"
                          >
                            <span className="material-symbols-outlined text-[18px]">history</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                    {expandedId === b.id && (
                      <tr className="bg-light-surface-container-low">
                        <td colSpan={5} className="px-gutter-lg py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                          <div className="flex flex-col gap-gutter-xs">
                            <p className="font-label text-label-md text-light-on-surface">
                              Change history ({b.history.length})
                            </p>
                            {b.history.length === 0 ? (
                              <p>Initial booking</p>
                            ) : (
                              <div className="flex flex-col gap-1.5">
                                {b.history.map((h, idx) => {
                                  const classLabel =
                                    h.previousClassLabel ||
                                    `${b.classType} Class ${String(b.sessionNumber).padStart(2, "0")}/${String(b.totalSessionsForType).padStart(2, "0")}`;
                                  return (
                                    <div
                                      key={`${b.id}-hist-${idx}`}
                                      className="rounded border border-light-outline-variant bg-white px-gutter-sm py-gutter-xs flex flex-col gap-1"
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
                                        <span className="font-label text-label-sm text-light-on-surface">
                                          {h.fromStatus} → {h.toStatus}{" "}
                                          <span className="text-light-on-surface-variant font-normal">
                                            by {h.by}
                                          </span>
                                        </span>
                                        <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                                          {formatDateDisplay(h.at)}
                                        </span>
                                      </div>

                                      {h.toStatus === "Rescheduled" && h.previousDate ? (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-gutter-md gap-y-1 pt-1 border-t border-light-outline-variant/60 text-[12px]">
                                          <p>
                                            <span className="font-label text-light-on-surface">Previous Date:</span>{" "}
                                            <span className="tabular-nums">{formatDateDisplay(h.previousDate)}</span>
                                          </p>
                                          <p>
                                            <span className="font-label text-light-on-surface">Previous Time:</span>{" "}
                                            <span className="tabular-nums">{h.previousTimeSlot || "—"}</span>
                                          </p>
                                          <p className="capitalize">
                                            <span className="font-label text-light-on-surface">Class:</span>{" "}
                                            {classLabel}
                                          </p>
                                          <p>
                                            <span className="font-label text-light-on-surface">Reason:</span>{" "}
                                            {h.reason || "—"}
                                          </p>
                                          {(h.previousTutorName || h.previousVehicleLabel) && (
                                            <p className="sm:col-span-2 text-light-on-surface-variant">
                                              <span className="font-label text-light-on-surface">Previous Tutor / Vehicle:</span>{" "}
                                              {h.previousTutorName || "—"} · {h.previousVehicleLabel || "—"}
                                            </p>
                                          )}
                                          {h.newDate && (
                                            <p className="sm:col-span-2 text-light-primary">
                                              <span className="font-label">Rescheduled To:</span>{" "}
                                              <span className="tabular-nums">
                                                {formatDateDisplay(h.newDate)} · {h.newTimeSlot}
                                              </span>
                                            </p>
                                          )}
                                        </div>
                                      ) : (
                                        h.note && (
                                          <p className="text-[12px] text-light-on-surface-variant">
                                            {h.note}
                                          </p>
                                        )
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-gutter-md py-gutter-xl text-center">
                      <div className="flex flex-col items-center gap-gutter-sm py-gutter-md">
                        <span className="w-12 h-12 rounded-full bg-light-secondary-container text-light-primary flex items-center justify-center">
                          <span className="material-symbols-outlined text-[24px]" aria-hidden="true">calendar_month</span>
                        </span>
                        <p className="font-body text-body-md text-light-on-surface-variant">
                          No sessions found for the selected filters.
                        </p>
                        {(user.role === "admin" || user.role === "manager") && (
                          <button
                            type="button"
                            onClick={() => openScheduleModal()}
                            className="inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
                            <span>Schedule first class</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
      </section>

      {/* Schedule Class Popup Modal */}
      {scheduleOpen && (
        <div
          className="animate-backdrop-fade fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-gutter-md"
          onClick={() => setScheduleOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Schedule Class"
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop w-full max-w-xl max-h-[90vh] bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-2xl overflow-hidden flex flex-col"
          >
            <header className="bg-gradient-to-r from-[#0B2E59] to-[#174680] text-white p-gutter-lg flex items-start justify-between gap-gutter-sm shrink-0">
              <div>
                <h2 className="font-headline text-headline-sm text-white">
                  Schedule Class
                </h2>
                <p className="font-body text-body-sm text-white/80">
                  Assign student, type, tutor &amp; check time-slot conflicts
                </p>
              </div>
              <button
                type="button"
                aria-label="Close schedule class popup"
                onClick={() => setScheduleOpen(false)}
                className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-white/15 hover:bg-white/25 text-white transition-colors shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
              </button>
            </header>
            <div className="p-gutter-lg overflow-y-auto flex-1 flex flex-col gap-gutter-md">

          {user.role !== "admin" && user.role !== "manager" ? (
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
                    min={minBookableDate}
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
                    const pastSlot = isSlotPast(bookingDate, slot);
                    const studentConflict = isTheoryBatch
                      ? undefined
                      : findStudentSlotConflict(studentId, bookingDate, slot);
                    const tutorConflict = findTutorSlotConflict(
                      tutorStaffId,
                      bookingDate,
                      slot,
                      classType
                    );
                    const vehicleConflict =
                      classType === "onroad" && vehicleId
                        ? findVehicleSlotConflict(vehicleId, bookingDate, slot)
                        : undefined;
                    return (
                      <option
                        key={slot}
                        value={slot}
                        disabled={pastSlot || Boolean(studentConflict)}
                      >
                        {pastSlot
                          ? `${slot} (Past / elapsed)`
                          : studentConflict
                            ? `${slot} (Student already scheduled)`
                            : tutorConflict
                              ? `${slot} (Selected tutor busy)`
                              : vehicleConflict
                                ? `${slot} (Selected vehicle booked)`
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
                    {vehicles.map((v) => {
                      const vehicleBusy = findVehicleSlotConflict(
                        v.id,
                        bookingDate,
                        timeSlot
                      );
                      const inService = v.status === "In service";
                      return (
                        <option
                          key={v.id}
                          value={v.id}
                          disabled={Boolean(vehicleBusy) || inService}
                        >
                          {inService
                            ? `${v.registrationNumber} · ${v.model} (In service)`
                            : vehicleBusy
                              ? `${v.registrationNumber} · ${v.model} (Already booked)`
                              : `${v.registrationNumber} · ${v.model} (${v.status})`}
                        </option>
                      );
                    })}
                  </select>
                  {currentVehicleInService && (
                    <span className="font-body text-body-sm text-light-error">
                      Selected vehicle is marked In service. Choose an Active vehicle.
                    </span>
                  )}
                  {currentVehicleConflict && (
                    <span className="font-body text-body-sm text-light-error">
                      Selected vehicle is already booked in this 1-hour slot ({currentVehicleConflict.studentName}). Choose another vehicle or time slot.
                    </span>
                  )}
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

              {isSelectedBookingSlotPast && (
                <p role="alert" className="p-gutter-xs rounded bg-amber-50 border border-amber-200 font-label text-label-sm text-amber-900">
                  Selected date/time has already elapsed. Choose an upcoming future date or time slot.
                </p>
              )}

              <button
                type="submit"
                disabled={isSelectedBookingSlotPast}
                className="w-full py-gutter-sm px-gutter-md rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-state-change"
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
      )}

      {/* Reschedule Class Popup Modal */}
      {rescheduleBooking && (
        <div
          className="animate-backdrop-fade fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-gutter-md"
          onClick={() => setRescheduleBooking(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={`Reschedule class for ${rescheduleBooking.studentName}`}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop w-full max-w-lg max-h-[90vh] bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-2xl overflow-hidden flex flex-col"
          >
            <header className="bg-gradient-to-r from-[#0B2E59] to-[#174680] text-white p-gutter-lg flex items-start justify-between gap-gutter-sm shrink-0">
              <div>
                <h2 className="font-headline text-headline-sm text-white">
                  Reschedule Class
                </h2>
                <p className="font-body text-body-sm text-white/85 capitalize">
                  {rescheduleBooking.studentName} · {rescheduleBooking.classType} Class {String(rescheduleBooking.sessionNumber).padStart(2, "0")}/{String(rescheduleBooking.totalSessionsForType).padStart(2, "0")}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close reschedule popup"
                onClick={() => setRescheduleBooking(null)}
                className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-white/15 hover:bg-white/25 text-white transition-colors shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
              </button>
            </header>

            <form onSubmit={handleRescheduleSubmit} className="p-gutter-lg overflow-y-auto flex-1 flex flex-col gap-gutter-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">New date</span>
                  <input
                    type="date"
                    required
                    min={minBookableDate}
                    value={rescheduleDate}
                    onChange={(e) => {
                      setRescheduleDate(e.target.value);
                      setRescheduleError(null);
                    }}
                    className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">New time slot</span>
                  <select
                    value={rescheduleSlot}
                    onChange={(e) => {
                      setRescheduleSlot(e.target.value);
                      setRescheduleError(null);
                    }}
                    className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                  >
                    {TIME_SLOTS.map((slot) => {
                      const pastSlot = isSlotPast(rescheduleDate, slot);
                      const sConf = findStudentSlotConflict(
                        rescheduleBooking.studentId,
                        rescheduleDate,
                        slot,
                        bookings,
                        rescheduleBooking.id
                      );
                      const tConf = findTutorSlotConflict(
                        rescheduleTutorId,
                        rescheduleDate,
                        slot,
                        rescheduleBooking.classType,
                        bookings,
                        rescheduleBooking.id
                      );
                      const vConf =
                        rescheduleBooking.classType === "onroad" && rescheduleVehicleId
                          ? findVehicleSlotConflict(
                              rescheduleVehicleId,
                              rescheduleDate,
                              slot,
                              bookings,
                              rescheduleBooking.id
                            )
                          : undefined;
                      return (
                        <option key={slot} value={slot} disabled={pastSlot || Boolean(sConf)}>
                          {pastSlot
                            ? `${slot} (Past / elapsed)`
                            : sConf
                              ? `${slot} (Student already scheduled)`
                              : tConf
                                ? `${slot} (Selected tutor busy)`
                                : vConf
                                  ? `${slot} (Selected vehicle booked)`
                                : slot}
                        </option>
                      );
                    })}
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Tutor</span>
                <select
                  value={rescheduleTutorId}
                  onChange={(e) => {
                    setRescheduleTutorId(e.target.value);
                    setRescheduleError(null);
                  }}
                  className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md text-light-on-surface"
                >
                  {tutors.map((t) => {
                    const tBusy = findTutorSlotConflict(
                      t.id,
                      rescheduleDate,
                      rescheduleSlot,
                      rescheduleBooking.classType,
                      bookings,
                      rescheduleBooking.id
                    );
                    return (
                      <option key={t.id} value={t.id} disabled={Boolean(tBusy)}>
                        {tBusy ? `${t.fullName} (Already scheduled)` : t.fullName}
                      </option>
                    );
                  })}
                </select>
              </label>

              {rescheduleBooking.classType === "onroad" ? (
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">Training vehicle</span>
                  <select
                    value={rescheduleVehicleId}
                    onChange={(e) => {
                      setRescheduleVehicleId(e.target.value);
                      setRescheduleError(null);
                    }}
                    className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-sm text-light-on-surface"
                  >
                    {vehicles.map((v) => {
                      const vBusy = findVehicleSlotConflict(
                        v.id,
                        rescheduleDate,
                        rescheduleSlot,
                        bookings,
                        rescheduleBooking.id
                      );
                      const inService = v.status === "In service";
                      return (
                        <option
                          key={v.id}
                          value={v.id}
                          disabled={Boolean(vBusy) || inService}
                        >
                          {inService
                            ? `${v.registrationNumber} · ${v.model} (In service)`
                            : vBusy
                              ? `${v.registrationNumber} · ${v.model} (Already booked)`
                              : `${v.registrationNumber} · ${v.model} (${v.status})`}
                        </option>
                      );
                    })}
                  </select>
                </label>
              ) : (
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">Room / Bay</span>
                  <input
                    type="text"
                    value={rescheduleLocation}
                    onChange={(e) => setRescheduleLocation(e.target.value)}
                    className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md"
                  />
                </label>
              )}

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Reschedule reason / remarks (optional)</span>
                <input
                  type="text"
                  value={rescheduleRemarks}
                  onChange={(e) => setRescheduleRemarks(e.target.value)}
                  placeholder="Student requested new slot..."
                  className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                />
              </label>

              {rescheduleError && (
                <div role="alert" className="p-gutter-sm rounded bg-light-error-container text-light-on-error-container font-body text-body-sm">
                  {rescheduleError}
                </div>
              )}

              <div className="flex items-center justify-end gap-gutter-xs pt-gutter-xs">
                <button
                  type="button"
                  onClick={() => setRescheduleBooking(null)}
                  className="px-gutter-md py-1.5 rounded border border-light-outline-variant font-label text-label-md text-light-on-surface"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={rescheduling || isSelectedRescheduleSlotPast}
                  className="px-gutter-lg py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {rescheduling ? "Rescheduling..." : "Confirm Reschedule"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </CrmShell>
  );
}
