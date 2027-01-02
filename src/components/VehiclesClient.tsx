"use client";

import React, { useEffect, useState } from "react";
import { CrmShell } from "@/components/CrmShell";
import { CameraPhotoPicker, UploadedFileState } from "@/components/CameraPhotoPicker";
import { SessionUser } from "@/lib/auth/session";
import {
  AttendanceStatus,
  ClassBooking,
  StaffAttendanceRecord,
  StaffMember,
  Student,
  Vehicle,
  VehicleLog,
} from "@/types/crm";
import {
  ATTENDANCE_OPTIONS,
  calculateTimeDurationLabel,
  formatDateDisplay,
  formatMobileDisplay,
  formatTimeDisplay,
  normalizeAttendanceStatus,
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

interface VehiclesClientProps {
  user: SessionUser;
  today: string;
  initialTab?: "vehicles" | "tutors";
  initialVehicles: Vehicle[];
  initialLogs: VehicleLog[];
  initialTutors: StaffMember[];
  initialStudents?: Student[];
  initialBookings?: ClassBooking[];
  initialAttendance: StaffAttendanceRecord[];
}

export function VehiclesClient({
  user,
  today,
  initialTab = "vehicles",
  initialVehicles,
  initialLogs,
  initialTutors,
  initialStudents = [],
  initialBookings = [],
  initialAttendance,
}: VehiclesClientProps) {
  const [activeTab, setActiveTab] = useState<"vehicles" | "tutors">(initialTab);
  const [vehicles, setVehicles] = useState<Vehicle[]>(initialVehicles);
  const [logs, setLogs] = useState<VehicleLog[]>(initialLogs);
  const [tutors, setTutors] = useState<StaffMember[]>(initialTutors);
  const [attendance, setAttendance] = useState<StaffAttendanceRecord[]>(initialAttendance);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "Active" | "In service">("all");
  const [vehicleFilter, setVehicleFilter] = useState<string>("all");
  const [bannerToast, setBannerToast] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  // Running log form state
  const [addLogOpen, setAddLogOpen] = useState(false);
  const [selectedBookingId, setSelectedBookingId] = useState("");
  const [logVehicleId, setLogVehicleId] = useState(initialVehicles[0]?.id || "");
  const [logDriverId, setLogDriverId] = useState(
    initialTutors.find((d) => d.isTutor)?.id || initialTutors[0]?.id || ""
  );
  const [logStudentId, setLogStudentId] = useState("");
  const [logStudentName, setLogStudentName] = useState("");
  const [logClassDetails, setLogClassDetails] = useState("");
  const [logTimeSlot, setLogTimeSlot] = useState(TIME_SLOTS[0]);
  const [logDate, setLogDate] = useState(today);
  const [startOdo, setStartOdo] = useState(String(initialVehicles[0]?.currentOdometer ?? 0));
  const [endOdo, setEndOdo] = useState(String((initialVehicles[0]?.currentOdometer ?? 0) + 42));
  const [purpose, setPurpose] = useState("On-road training");
  const [remarks, setRemarks] = useState("");
  const [tripError, setTripError] = useState<string | null>(null);
  const [tripToast, setTripToast] = useState<string | null>(null);

  // Add vehicle form state (Admin)
  const [addVehicleOpen, setAddVehicleOpen] = useState(false);
  const [newReg, setNewReg] = useState("");
  const [newModel, setNewModel] = useState("");
  const [newOdo, setNewOdo] = useState("0");
  const [newVehPhoto, setNewVehPhoto] = useState<UploadedFileState | null>(null);
  const [newRcBook, setNewRcBook] = useState<UploadedFileState | null>(null);
  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const [editVehPhoto, setEditVehPhoto] = useState<UploadedFileState | null>(null);
  const [editRcBook, setEditRcBook] = useState<UploadedFileState | null>(null);

  // Add tutor form state (Admin)
  const [addTutorOpen, setAddTutorOpen] = useState(false);
  const [tutorName, setTutorName] = useState("");
  const [tutorDesignation, setTutorDesignation] = useState("Driving Instructor");
  const [tutorMobile, setTutorMobile] = useState("");
  const [tutorAddress, setTutorAddress] = useState("");
  const [tutorDlNumber, setTutorDlNumber] = useState("");
  const [tutorPhoto, setTutorPhoto] = useState<UploadedFileState | null>(null);
  const [tutorDlPhoto, setTutorDlPhoto] = useState<UploadedFileState | null>(null);
  const [editingTutorId, setEditingTutorId] = useState<string | null>(null);
  const [editTutorDlNum, setEditTutorDlNum] = useState("");
  const [editTutorPhoto, setEditTutorPhoto] = useState<UploadedFileState | null>(null);
  const [editTutorDlPhoto, setEditTutorDlPhoto] = useState<UploadedFileState | null>(null);

  // Preview modal for uploaded photos / RC / DL
  const [previewDoc, setPreviewDoc] = useState<{ title: string; url: string } | null>(null);

  const canManageTutors = user.role === "manager" || user.role === "owner";
  const canManageVehicles = user.role === "manager" || user.role === "owner";
  const canUpdateVehicleStatus =
    user.role === "admin" || user.role === "manager" || user.role === "owner";
  const canUploadVehiclePhoto = canManageVehicles;
  const canUploadVehicleRc = user.role === "manager" || user.role === "owner";
  const todayAtt = attendance.filter((a) => a.attendanceDate === today);
  const presentTutorsCount = todayAtt.filter((a) => {
    const status = normalizeAttendanceStatus(a.status);
    return status === "Present" || status === "Half day leave" || status === "Permission";
  }).length;
  const activeVehiclesCount = vehicles.filter((v) => v.status === "Active").length;
  const inServiceVehiclesCount = vehicles.filter((v) => v.status === "In service").length;
  const rcUploadedCount = vehicles.filter((v) => Boolean(v.rcBookUrl)).length;
  const photoUploadedCount = vehicles.filter((v) => Boolean(v.photoUrl)).length;
  const todayLogs = logs.filter((l) => l.logDate === today);
  const todayKm = todayLogs.reduce((sum, l) => sum + l.distanceKm, 0);
  const totalLoggedKm = logs.reduce((sum, l) => sum + l.distanceKm, 0);

  const leaveTutorsCount = todayAtt.filter(
    (a) => normalizeAttendanceStatus(a.status) === "Leave"
  ).length;
  const halfDayTutorsCount = todayAtt.filter(
    (a) => normalizeAttendanceStatus(a.status) === "Half day leave"
  ).length;
  const permissionTutorsCount = todayAtt.filter(
    (a) => normalizeAttendanceStatus(a.status) === "Permission"
  ).length;
  const tutorPhotosCount = tutors.filter((t) => Boolean(t.photoUrl)).length;
  const tutorDlUploadedCount = tutors.filter(
    (t) => Boolean(t.drivingLicensePhotoUrl)
  ).length;

  useEffect(() => {
    if (!addLogOpen && !addVehicleOpen && !addTutorOpen && !previewDoc) return;
    function onKeyDown(ev: KeyboardEvent) {
      if (ev.key === "Escape") {
        setAddLogOpen(false);
        setAddVehicleOpen(false);
        setAddTutorOpen(false);
        setPreviewDoc(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [addLogOpen, addVehicleOpen, addTutorOpen, previewDoc]);

  function onSelectLogVehicle(id: string) {
    setLogVehicleId(id);
    const v = vehicles.find((item) => item.id === id);
    if (v) {
      setStartOdo(String(v.currentOdometer));
      setEndOdo(String(v.currentOdometer + 40));
    }
  }

  function onSelectBookingForLog(bookingId: string) {
    setSelectedBookingId(bookingId);
    if (!bookingId) return;
    const booking = initialBookings.find((b) => b.id === bookingId);
    if (!booking) return;
    if (booking.vehicleId) {
      onSelectLogVehicle(booking.vehicleId);
    }
    if (booking.tutorStaffId) {
      setLogDriverId(booking.tutorStaffId);
    }
    setLogDate(booking.bookingDate || today);
    setLogTimeSlot(booking.timeSlot || TIME_SLOTS[0]);
    setLogStudentId(booking.studentId || "");
    setLogStudentName(booking.studentName || "");
    const typeLabel =
      booking.classType === "onroad"
        ? "On-road"
        : booking.classType === "simulator"
          ? "Simulator"
          : "Theory";
    setLogClassDetails(
      `${typeLabel} Class ${booking.sessionNumber}/${booking.totalSessionsForType}`
    );
  }

  async function handleSaveLog(e: React.FormEvent) {
    e.preventDefault();
    setTripError(null);
    setTripToast(null);
    const res = await fetch("/api/vehicles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        vehicleId: logVehicleId,
        driverStaffId: logDriverId,
        studentId: logStudentId || undefined,
        studentName: logStudentName.trim() || undefined,
        classDetails: logClassDetails.trim() || undefined,
        timeSlot: logTimeSlot || undefined,
        logDate,
        startOdometer: Number(startOdo),
        endOdometer: Number(endOdo),
        purpose,
        remarks,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setTripError(data.error || "Unable to save running entry");
      return;
    }
    setLogs((prev) => [data.log, ...prev]);
    setVehicles((prev) =>
      prev.map((v) =>
        v.id === logVehicleId
          ? { ...v, currentOdometer: Math.max(v.currentOdometer, data.log.endOdometer) }
          : v
      )
    );
    setStartOdo(String(data.log.endOdometer));
    setEndOdo(String(data.log.endOdometer + 40));
    setSelectedBookingId("");
    setLogStudentId("");
    setLogStudentName("");
    setLogClassDetails("");
    setRemarks("");
    setAddLogOpen(false);
    setTripToast(`Trip distance (${data.log.distanceKm} km) recorded.`);
    setBannerToast(`Recorded ${data.log.distanceKm} km trip for ${data.log.registrationNumber}.`);
  }

  async function handleChangeVehicleStatus(
    v: Vehicle,
    nextStatus: "Active" | "In service"
  ) {
    if (!canUpdateVehicleStatus || v.status === nextStatus) return;
    const previousStatus = v.status;
    setBannerError(null);
    setVehicles((prev) =>
      prev.map((item) => (item.id === v.id ? { ...item, status: nextStatus } : item))
    );
    setBannerToast(`Updated ${v.registrationNumber} status to ${nextStatus}.`);
    try {
      const res = await fetch("/api/vehicles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vehicleId: v.id, status: nextStatus }),
      });
      if (!res.ok) {
        setVehicles((prev) =>
          prev.map((item) =>
            item.id === v.id ? { ...item, status: previousStatus } : item
          )
        );
        setBannerToast(null);
        const data = await res.json().catch(() => ({}));
        setBannerError(data.error || "Unable to update vehicle status");
      }
    } catch {
      setVehicles((prev) =>
        prev.map((item) =>
          item.id === v.id ? { ...item, status: previousStatus } : item
        )
      );
      setBannerToast(null);
      setBannerError("Network error while updating vehicle status");
    }
  }

  async function handleRemoveVehicle(v: Vehicle) {
    if (!canManageVehicles) return;
    setBannerError(null);
    setBannerToast(null);
    const res = await fetch("/api/vehicles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "remove_vehicle",
        vehicleId: v.id,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBannerError(data.error || "Failed to remove vehicle");
      return;
    }
    const nextVehicles = vehicles.filter((item) => item.id !== v.id);
    setVehicles(nextVehicles);
    if (editingVehicleId === v.id) setEditingVehicleId(null);
    if (logVehicleId === v.id) {
      const fallback = nextVehicles[0];
      setLogVehicleId(fallback?.id || "");
      setStartOdo(String(fallback?.currentOdometer ?? 0));
      setEndOdo(String((fallback?.currentOdometer ?? 0) + 40));
    }
    setBannerToast(`Removed vehicle ${v.registrationNumber}.`);
  }

  async function handleAddVehicle(e: React.FormEvent) {
    e.preventDefault();
    setBannerError(null);
    setBannerToast(null);
    const res = await fetch("/api/vehicles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add_vehicle",
        registrationNumber: newReg,
        model: newModel,
        currentOdometer: Number(newOdo || 0),
        photo: newVehPhoto || undefined,
        rcBook: canUploadVehicleRc ? newRcBook || undefined : undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBannerError(data.error || "Failed to add vehicle");
      return;
    }
    setVehicles((prev) => [...prev, data.vehicle]);
    setNewReg("");
    setNewModel("");
    setNewOdo("0");
    setNewVehPhoto(null);
    setNewRcBook(null);
    setAddVehicleOpen(false);
    setBannerToast(`Added vehicle ${data.vehicle.registrationNumber}.`);
  }

  async function handleUpdateVehicleFiles(e: React.FormEvent) {
    e.preventDefault();
    if (!editingVehicleId) return;
    setBannerError(null);
    const res = await fetch("/api/vehicles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_vehicle_files",
        vehicleId: editingVehicleId,
        photo: canUploadVehiclePhoto ? editVehPhoto || undefined : undefined,
        rcBook: canUploadVehicleRc ? editRcBook || undefined : undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBannerError(data.error || "Failed to update vehicle documents");
      return;
    }
    setVehicles((prev) =>
      prev.map((v) => (v.id === editingVehicleId ? data.vehicle : v))
    );
    setEditingVehicleId(null);
    setEditVehPhoto(null);
    setEditRcBook(null);
    setBannerToast(
      canUploadVehicleRc
        ? `Updated RC book for ${data.vehicle.registrationNumber}.`
        : `Updated vehicle photo for ${data.vehicle.registrationNumber}.`
    );
  }

  async function handleAddTutor(e: React.FormEvent) {
    e.preventDefault();
    setBannerError(null);
    setBannerToast(null);
    const res = await fetch("/api/vehicles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add_tutor",
        fullName: tutorName,
        designation: tutorDesignation,
        mobile: tutorMobile,
        address: tutorAddress,
        drivingLicenseNumber: tutorDlNumber,
        photo: tutorPhoto || undefined,
        drivingLicensePhoto: tutorDlPhoto || undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBannerError(data.error || "Failed to add tutor");
      return;
    }
    setTutors((prev) => [...prev, data.tutor]);
    setAttendance((prev) => [
      ...prev,
      {
        id: `att-${data.tutor.id}`,
        staffId: data.tutor.id,
        staffName: data.tutor.fullName,
        designation: data.tutor.designation,
        attendanceDate: today,
        status: "Present",
        checkIn: "08:30",
        checkOut: "",
        remarks: "",
      },
    ]);
    setTutorName("");
    setTutorMobile("");
    setTutorAddress("");
    setTutorDlNumber("");
    setTutorPhoto(null);
    setTutorDlPhoto(null);
    setAddTutorOpen(false);
    setBannerToast(`Added tutor ${data.tutor.fullName}.`);
  }

  async function handleUpdateTutorFiles(e: React.FormEvent) {
    e.preventDefault();
    if (!editingTutorId) return;
    setBannerError(null);
    const res = await fetch("/api/vehicles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_tutor_files",
        staffId: editingTutorId,
        drivingLicenseNumber: editTutorDlNum,
        photo: editTutorPhoto || undefined,
        drivingLicensePhoto: editTutorDlPhoto || undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBannerError(data.error || "Failed to update tutor files");
      return;
    }
    setTutors((prev) =>
      prev.map((t) => (t.id === editingTutorId ? data.tutor : t))
    );
    setEditingTutorId(null);
    setEditTutorPhoto(null);
    setEditTutorDlPhoto(null);
    setBannerToast(`Updated photo / driving license for ${data.tutor.fullName}.`);
  }

  async function handleRemoveTutor(tutor: StaffMember) {
    setBannerError(null);
    setBannerToast(null);
    const res = await fetch("/api/vehicles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "remove_tutor",
        staffId: tutor.id,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBannerError(data.error || "Failed to remove tutor");
      return;
    }

    const nextTutors = tutors.filter((t) => t.id !== tutor.id);
    setTutors(nextTutors);
    if (Array.isArray(data.vehicles)) setVehicles(data.vehicles);
    if (Array.isArray(data.attendance)) {
      setAttendance(data.attendance);
    } else {
      setAttendance((prev) => prev.filter((a) => a.staffId !== tutor.id));
    }
    if (editingTutorId === tutor.id) setEditingTutorId(null);
    if (logDriverId === tutor.id) {
      setLogDriverId(nextTutors.find((d) => d.isTutor)?.id || nextTutors[0]?.id || "");
    }
    setBannerToast(`Removed tutor ${tutor.fullName}.`);
  }

  async function handleChangeAttendance(
    member: StaffMember,
    next: AttendanceStatus,
    nextCheckIn?: string,
    nextCheckOut?: string
  ) {
    const previousAttendance = attendance;
    const isWorking =
      next === "Present" || next === "Half day leave" || next === "Permission";
    setAttendance((prev) => {
      const existing = prev.find(
        (a) => a.staffId === member.id && a.attendanceDate === today
      );
      if (existing) {
        const updatedCheckIn =
          nextCheckIn !== undefined
            ? nextCheckIn
            : isWorking && !existing.checkIn
              ? "08:30"
              : !isWorking && nextCheckOut === undefined
                ? ""
                : existing.checkIn;
        const updatedCheckOut =
          nextCheckOut !== undefined
            ? nextCheckOut
            : !isWorking && nextCheckIn === undefined
              ? ""
              : existing.checkOut;
        return prev.map((a) =>
          a.staffId === member.id && a.attendanceDate === today
            ? {
                ...a,
                status: next,
                checkIn: updatedCheckIn,
                checkOut: updatedCheckOut,
              }
            : a
        );
      }
      return [
        ...prev,
        {
          id: `temp-${member.id}`,
          staffId: member.id,
          staffName: member.fullName,
          designation: member.designation,
          attendanceDate: today,
          status: next,
          checkIn: nextCheckIn !== undefined ? nextCheckIn : isWorking ? "08:30" : "",
          checkOut: nextCheckOut !== undefined ? nextCheckOut : "",
          remarks: "",
        },
      ];
    });
    try {
      const res = await fetch("/api/vehicles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "attendance",
          staffId: member.id,
          attendanceDate: today,
          status: next,
          checkIn: nextCheckIn,
          checkOut: nextCheckOut,
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.attendance)) {
        setAttendance(data.attendance);
      } else {
        setAttendance(previousAttendance);
      }
    } catch {
      setAttendance(previousAttendance);
    }
  }

  const q = search.trim().toLowerCase();
  const filteredVehicles = vehicles.filter((v) => {
    const matchesQ =
      !q ||
      v.registrationNumber.toLowerCase().includes(q) ||
      v.model.toLowerCase().includes(q) ||
      v.assignedTutorName.toLowerCase().includes(q);
    if (!matchesQ) return false;
    if (statusFilter !== "all" && v.status !== statusFilter) return false;
    return true;
  });

  const filteredLogs = logs.filter((l) => {
    if (vehicleFilter !== "all" && l.vehicleId !== vehicleFilter) return false;
    if (
      q &&
      !l.registrationNumber.toLowerCase().includes(q) &&
      !l.driverName.toLowerCase().includes(q) &&
      !(l.studentName || "").toLowerCase().includes(q) &&
      !(l.classDetails || "").toLowerCase().includes(q) &&
      !(l.timeSlot || "").toLowerCase().includes(q) &&
      !l.purpose.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  const filteredTutors = tutors.filter(
    (t) =>
      !q ||
      t.fullName.toLowerCase().includes(q) ||
      t.designation.toLowerCase().includes(q) ||
      t.mobile.includes(q) ||
      (t.drivingLicenseNumber || "").toLowerCase().includes(q)
  );

  return (
    <CrmShell
      title="Vehicles & tutors"
      subtitle={`${formatDateDisplay(today)} · Fleet photos, RC books, tutors & attendance`}
      user={user}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search plate, car, or tutor..."
      primaryActionLabel={
        activeTab === "vehicles"
          ? canManageVehicles
            ? "Add vehicle"
            : undefined
          : canManageTutors
            ? "Add tutor"
            : undefined
      }
      onPrimaryAction={
        activeTab === "vehicles"
          ? canManageVehicles
            ? () => setAddVehicleOpen(true)
            : undefined
          : canManageTutors
            ? () => setAddTutorOpen(true)
            : undefined
      }
    >
      {/* Section Switcher & Quick Action Cards */}
      <section aria-label="Vehicles and tutors navigation" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <button
          type="button"
          onClick={() => setActiveTab("vehicles")}
          style={{ animationDelay: "0ms" }}
          className={`group animate-fade-slide-up h-full text-left bg-light-surface-container-lowest shadow-sm hover:shadow-md hover:-translate-y-1 active:scale-[0.99] rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-200 ${
            activeTab === "vehicles"
              ? "border-2 border-light-primary ring-2 ring-light-primary/15"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded-md bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-200">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">directions_car</span>
          </span>
          <div className="min-w-0">
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              Vehicles ({vehicles.length})
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              {activeVehiclesCount} active · {inServiceVehiclesCount} in service
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("tutors")}
          style={{ animationDelay: "50ms" }}
          className={`group animate-fade-slide-up h-full text-left bg-light-surface-container-lowest shadow-sm hover:shadow-md hover:-translate-y-1 active:scale-[0.99] rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-200 ${
            activeTab === "tutors"
              ? "border-2 border-light-primary ring-2 ring-light-primary/15"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-200">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">badge</span>
          </span>
          <div className="min-w-0">
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              Tutors ({tutors.length})
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              {presentTutorsCount}/{tutors.length} present today
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("vehicles")}
          style={{ animationDelay: "100ms" }}
          className="group animate-fade-slide-up h-full text-left bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary shadow-sm hover:shadow-md hover:-translate-y-1 active:scale-[0.99] rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-200"
        >
          <span className="w-11 h-11 rounded-md bg-light-tertiary-container text-light-on-tertiary-container flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-200">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">speed</span>
          </span>
          <div className="min-w-0">
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              {todayKm.toLocaleString("en-IN")} km today
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              {todayLogs.length} trips today · {totalLoggedKm.toLocaleString("en-IN")} km total
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setTripError(null);
            setTripToast(null);
            setAddLogOpen(true);
          }}
          style={{ animationDelay: "150ms" }}
          className="group animate-fade-slide-up h-full text-left bg-gradient-to-br from-[#0B2E59] to-[#174680] text-white shadow-sm hover:shadow-lg hover:-translate-y-1 active:scale-[0.99] rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-200"
        >
          <span className="w-11 h-11 rounded-md bg-white/15 border border-white/20 text-white flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-200">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">add_road</span>
          </span>
          <div className="min-w-0">
            <p className="font-headline text-label-lg text-white">Add running entry</p>
            <p className="font-body text-body-sm text-white/80">Log odometer &amp; driver trip</p>
          </div>
        </button>
      </section>

      {bannerToast && (
        <div role="status" className="animate-fade-slide-up p-gutter-sm rounded bg-success-container text-on-success-container font-label text-label-md">
          {bannerToast}
        </div>
      )}
      {bannerError && (
        <div role="alert" className="animate-fade-slide-up p-gutter-sm rounded bg-light-error-container text-light-on-error-container font-label text-label-md">
          {bannerError}
        </div>
      )}

      {/* ==================== VEHICLES TAB ==================== */}
      {activeTab === "vehicles" && (
        <>
          {/* Fleet Overview Summary Widgets */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-md items-stretch">
            {/* Widget 1: Fleet Availability */}
            <article
              style={{ animationDelay: "180ms" }}
              className="animate-fade-slide-up bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md shadow-sm hover:shadow-md transition-shadow duration-200 flex flex-col justify-between gap-gutter-sm"
            >
              <div className="flex items-center justify-between gap-gutter-sm">
                <div>
                  <h3 className="font-headline text-label-lg text-light-on-surface">Fleet availability</h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Active training cars vs service bay
                  </p>
                </div>
                <span className="w-9 h-9 rounded-md bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">garage</span>
                </span>
              </div>
              <div>
                <div className="flex items-center justify-between font-label text-label-sm mb-1.5">
                  <span className="text-emerald-700 tabular-nums">{activeVehiclesCount} Active</span>
                  <span className="text-amber-700 tabular-nums">{inServiceVehiclesCount} In service</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-light-surface-container overflow-hidden flex">
                  <div
                    className="h-full bg-emerald-600 transition-all duration-500"
                    style={{
                      width: `${vehicles.length > 0 ? Math.round((activeVehiclesCount / vehicles.length) * 100) : 0}%`,
                    }}
                  />
                  <div
                    className="h-full bg-amber-500 transition-all duration-500"
                    style={{
                      width: `${vehicles.length > 0 ? Math.round((inServiceVehiclesCount / vehicles.length) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-gutter-xs pt-1 border-t border-light-outline-variant/60">
                {(["all", "Active", "In service"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-0.5 rounded-full font-label text-label-sm transition-colors ${
                      statusFilter === st
                        ? "bg-light-primary text-light-on-primary"
                        : "bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container"
                    }`}
                  >
                    {st === "all" ? `All (${vehicles.length})` : st}
                  </button>
                ))}
              </div>
            </article>

            {/* Widget 2: Photos & RC Book Compliance */}
            <article
              style={{ animationDelay: "220ms" }}
              className="animate-fade-slide-up bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md shadow-sm hover:shadow-md transition-shadow duration-200 flex flex-col justify-between gap-gutter-sm"
            >
              <div className="flex items-center justify-between gap-gutter-sm">
                <div>
                  <h3 className="font-headline text-label-lg text-light-on-surface">Photos &amp; RC records</h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Documentation coverage across fleet
                  </p>
                </div>
                <span className="w-9 h-9 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">description</span>
                </span>
              </div>
              <div className="flex flex-col gap-2.5">
                <div>
                  <div className="flex items-center justify-between text-label-sm font-label mb-1">
                    <span className="text-light-on-surface-variant">Vehicle photos uploaded</span>
                    <span className="font-mono text-light-on-surface tabular-nums">
                      {photoUploadedCount} / {vehicles.length}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-light-surface-container overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0B2E59] transition-all duration-500"
                      style={{
                        width: `${vehicles.length > 0 ? Math.round((photoUploadedCount / vehicles.length) * 100) : 0}%`,
                      }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between text-label-sm font-label mb-1">
                    <span className="text-light-on-surface-variant">RC books uploaded</span>
                    <span className="font-mono text-light-on-surface tabular-nums">
                      {rcUploadedCount} / {vehicles.length}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-light-surface-container overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#01677C] transition-all duration-500"
                      style={{
                        width: `${vehicles.length > 0 ? Math.round((rcUploadedCount / vehicles.length) * 100) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </article>

            {/* Widget 3: Live Odometer Readings */}
            <article
              style={{ animationDelay: "260ms" }}
              className="animate-fade-slide-up bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md shadow-sm hover:shadow-md transition-shadow duration-200 flex flex-col justify-between gap-gutter-sm"
            >
              <div className="flex items-center justify-between gap-gutter-sm">
                <div>
                  <h3 className="font-headline text-label-lg text-light-on-surface">Odometer snapshot</h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Click a vehicle to filter its running logs
                  </p>
                </div>
                <span className="w-9 h-9 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">analytics</span>
                </span>
              </div>
              {vehicles.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">No vehicles added yet.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs max-h-28 overflow-y-auto pr-1">
                  {vehicles.map((v) => {
                    const selectedForLogs = vehicleFilter === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() =>
                          setVehicleFilter(selectedForLogs ? "all" : v.id)
                        }
                        className={`text-left rounded p-gutter-xs border transition-colors ${
                          selectedForLogs
                            ? "border-light-primary bg-light-secondary-container/50"
                            : "border-light-outline-variant/70 bg-light-surface-container-low hover:bg-light-surface-container"
                        }`}
                      >
                        <p className="font-mono text-[12px] text-light-on-surface truncate">
                          {v.registrationNumber}
                        </p>
                        <p className="font-mono text-[11px] text-light-primary tabular-nums">
                          {v.currentOdometer.toLocaleString("en-IN")} km
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </article>
          </section>

          {/* Fleet + Running Logs Full-Width Stacked */}
          <div className="flex flex-col gap-gutter-lg">
            <section
              style={{ animationDelay: "300ms" }}
              className="animate-fade-slide-up w-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-sm overflow-hidden"
            >
                <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div>
                    <h2 className="font-headline text-headline-sm text-light-on-surface">
                      Fleet, vehicle photos &amp; RC books
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Upload or inspect vehicle photos and RC documents
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-gutter-xs">
                    {(["all", "Active", "In service"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        className={`px-gutter-sm py-1 rounded font-label text-label-sm ${
                          statusFilter === st
                            ? "bg-light-primary text-light-on-primary"
                            : "text-light-on-surface-variant hover:bg-light-surface-container"
                        }`}
                      >
                        {st === "all" ? "All" : st}
                      </button>
                    ))}
                    {canManageVehicles && (
                      <button
                        type="button"
                        onClick={() => setAddVehicleOpen(true)}
                        className="px-gutter-sm py-1 rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container"
                      >
                        + Add vehicle
                      </button>
                    )}
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                      <tr>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">Vehicle</th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">Tutor</th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">Odometer</th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">RC book</th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">Status</th>
                        {canManageVehicles && (
                          <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right">Actions</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                      {filteredVehicles.map((v) => (
                        <React.Fragment key={v.id}>
                          <tr className="hover:bg-light-surface-container-low">
                            <td className="px-gutter-md py-gutter-sm">
                              <div className="flex items-center gap-gutter-sm">
                                {v.photoUrl ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewDoc({
                                        title: `${v.registrationNumber} · ${v.model}`,
                                        url: v.photoUrl!,
                                      })
                                    }
                                    className="w-12 h-9 rounded overflow-hidden border border-light-outline-variant shrink-0 bg-light-surface-container-low"
                                  >
                                    <img
                                      src={v.photoUrl}
                                      alt={v.registrationNumber}
                                      className="w-full h-full object-cover"
                                    />
                                  </button>
                                ) : (
                                  <span className="w-12 h-9 rounded border border-light-outline-variant bg-light-surface-container-low flex items-center justify-center shrink-0 text-light-on-surface-variant">
                                    <span className="material-symbols-outlined text-[18px]">directions_car</span>
                                  </span>
                                )}
                                <div>
                                  <p className="font-mono text-mono-md text-light-on-surface">{v.registrationNumber}</p>
                                  <p className="font-body text-body-sm text-light-on-surface-variant">{v.model}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface">
                              {v.assignedTutorName}
                            </td>
                            <td className="px-gutter-md py-gutter-sm font-mono text-mono-md text-light-on-surface tabular-nums">
                              {v.currentOdometer.toLocaleString("en-IN")} km
                            </td>
                            <td className="px-gutter-md py-gutter-sm">
                              {v.rcBookUrl ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewDoc({
                                      title: `RC Book · ${v.registrationNumber}`,
                                      url: v.rcBookUrl!,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-gutter-xs py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-primary hover:bg-light-surface-container"
                                >
                                  <span className="material-symbols-outlined text-[14px]">description</span>
                                  <span>View RC</span>
                                </button>
                              ) : (
                                <span className="font-body text-body-sm text-light-on-surface-variant">Not uploaded</span>
                              )}
                            </td>
                            <td className="px-gutter-md py-gutter-sm">
                              {canUpdateVehicleStatus ? (
                                <select
                                  aria-label={`Status for ${v.registrationNumber}`}
                                  value={v.status}
                                  onChange={(e) =>
                                    handleChangeVehicleStatus(
                                      v,
                                      e.target.value as "Active" | "In service"
                                    )
                                  }
                                  className={`rounded-md border border-light-outline-variant px-gutter-sm py-1 font-label text-label-sm focus:outline-none focus:ring-2 focus:ring-light-primary ${
                                    v.status === "Active"
                                      ? "bg-success-container text-on-success-container"
                                      : "bg-warning-container text-on-warning-container"
                                  }`}
                                >
                                  <option value="Active">Active</option>
                                  <option value="In service">In service</option>
                                </select>
                              ) : (
                                <span
                                  className={`inline-flex px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm whitespace-nowrap ${
                                    v.status === "Active"
                                      ? "bg-success-container text-on-success-container"
                                      : "bg-warning-container text-on-warning-container"
                                  }`}
                                >
                                  {v.status}
                                </span>
                              )}
                            </td>
                            {canManageVehicles && (
                              <td className="px-gutter-md py-gutter-sm text-right">
                                <div className="inline-flex items-center justify-end gap-gutter-xs">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingVehicleId(editingVehicleId === v.id ? null : v.id)
                                    }
                                    className="px-gutter-xs py-1 rounded border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container whitespace-nowrap"
                                  >
                                    {canUploadVehicleRc ? "Upload / RC" : "Upload"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveVehicle(v)}
                                    className="px-gutter-sm py-1 rounded border border-red-300 bg-red-50 text-red-800 font-label text-label-sm hover:bg-red-100 whitespace-nowrap"
                                  >
                                    Remove
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                          {editingVehicleId === v.id && (
                            <tr className="bg-light-surface-container-low">
                              <td colSpan={6} className="px-gutter-md py-gutter-sm">
                                <form onSubmit={handleUpdateVehicleFiles} className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm items-end">
                                  {canUploadVehiclePhoto && (
                                    <CameraPhotoPicker
                                      label="Update vehicle photo"
                                      accept="image/*"
                                      value={editVehPhoto}
                                      onChange={setEditVehPhoto}
                                      defaultFacing="environment"
                                      compact
                                    />
                                  )}
                                  {canUploadVehicleRc && (
                                    <CameraPhotoPicker
                                      label="Update RC book (image / PDF)"
                                      accept="image/*,.pdf"
                                      value={editRcBook}
                                      onChange={setEditRcBook}
                                      defaultFacing="environment"
                                      compact
                                    />
                                  )}
                                  <button
                                    type="submit"
                                    className="justify-self-start px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container"
                                  >
                                    {canUploadVehicleRc ? "Save files" : "Save photo"}
                                  </button>
                                </form>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Running Logs */}
              <section
                style={{ animationDelay: "340ms" }}
                className="animate-fade-slide-up w-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-sm overflow-hidden"
              >
                <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant bg-light-surface-container-low/40 flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div>
                    <h2 className="font-headline text-headline-sm text-light-on-surface">Running logs</h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Total distance in view:{" "}
                      <strong className="font-mono tabular-nums">
                        {filteredLogs.reduce((s, l) => s + l.distanceKm, 0).toLocaleString("en-IN")} km
                      </strong>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-gutter-xs">
                    <select
                      value={vehicleFilter}
                      onChange={(e) => setVehicleFilter(e.target.value)}
                      aria-label="Filter logs by vehicle"
                      className="rounded border border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-sm py-1"
                    >
                      <option value="all">All vehicles</option>
                      {vehicles.map((v) => (
                        <option key={v.id} value={v.id}>{v.registrationNumber}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        setTripError(null);
                        setTripToast(null);
                        setAddLogOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container transition-colors"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">add</span>
                      <span>Add running entry</span>
                    </button>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                      <tr>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Date &amp; time</th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Vehicle</th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Student &amp; class details</th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Tutor</th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Odometer</th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right whitespace-nowrap">Distance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                      {filteredLogs.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-gutter-lg py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">
                            No running logs recorded for this selection yet.
                          </td>
                        </tr>
                      ) : (
                        filteredLogs.map((l) => (
                          <tr key={l.id} className="hover:bg-light-surface-container-low transition-colors">
                            <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                              <p className="font-body text-body-sm text-light-on-surface">
                                {formatDateDisplay(l.logDate)}
                              </p>
                              <p className="font-mono text-[11px] text-light-primary tabular-nums">
                                {l.timeSlot || "Time not specified"}
                              </p>
                            </td>
                            <td className="px-gutter-md py-gutter-sm">
                              <p className="font-mono text-mono-sm text-light-on-surface">{l.registrationNumber}</p>
                              <p className="font-body text-body-sm text-light-on-surface-variant">{l.purpose}</p>
                            </td>
                            <td className="px-gutter-md py-gutter-sm">
                              <p className="font-label text-label-md text-light-on-surface">
                                {l.studentName || "—"}
                              </p>
                              {l.classDetails && (
                                <span className="inline-block mt-0.5 px-2 py-0.5 rounded bg-light-secondary-container/70 text-light-primary font-label text-[11px]">
                                  {l.classDetails}
                                </span>
                              )}
                            </td>
                            <td className="px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface">
                              {l.driverName}
                            </td>
                            <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                              {l.startOdometer} → {l.endOdometer}
                            </td>
                            <td className="px-gutter-md py-gutter-sm font-mono text-mono-md text-light-on-surface text-right tabular-nums">
                              {l.distanceKm} km
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
          </div>

          {/* Add Running Entry Popup Modal */}
          {addLogOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="add-running-log-title"
              className="animate-backdrop-fade fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-gutter-md"
              onClick={() => setAddLogOpen(false)}
            >
              <section
                onClick={(e) => e.stopPropagation()}
                className="animate-modal-pop w-full max-w-xl max-h-[90vh] bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-2xl overflow-hidden flex flex-col"
              >
                <header className="bg-gradient-to-r from-[#0B2E59] to-[#174680] text-white p-gutter-lg flex items-center justify-between gap-gutter-sm shrink-0">
                  <div>
                    <h2 id="add-running-log-title" className="font-headline text-headline-sm text-white">
                      Add running entry
                    </h2>
                    <p className="font-body text-body-sm text-white/80">
                      Link scheduled class or enter student name, class details &amp; time
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Close running entry popup"
                    onClick={() => setAddLogOpen(false)}
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
                  </button>
                </header>

                <form onSubmit={handleSaveLog} className="p-gutter-lg flex flex-col gap-gutter-sm overflow-y-auto">
                  {initialBookings.length > 0 && (
                    <label className="flex flex-col gap-gutter-xs p-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-low/70">
                      <span className="font-label text-label-sm text-light-primary">
                        Quick-fill from scheduled class (optional)
                      </span>
                      <select
                        value={selectedBookingId}
                        onChange={(e) => onSelectBookingForLog(e.target.value)}
                        className="rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface"
                      >
                        <option value="">-- Choose scheduled class to auto-fill --</option>
                        {initialBookings.map((b) => (
                          <option key={b.id} value={b.id}>
                            {formatDateDisplay(b.bookingDate)} · {b.timeSlot} · {b.studentName} ·{" "}
                            {b.classType === "onroad"
                              ? "On-road"
                              : b.classType === "simulator"
                                ? "Simulator"
                                : "Theory"}{" "}
                            Class {b.sessionNumber}/{b.totalSessionsForType} ({b.tutorName})
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-light-on-surface">Vehicle</span>
                    <select
                      value={logVehicleId}
                      onChange={(e) => onSelectLogVehicle(e.target.value)}
                      className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-md text-light-on-surface"
                    >
                      {vehicles.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.registrationNumber} · {v.model}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-md text-light-on-surface">Date</span>
                      <input
                        type="date"
                        required
                        value={logDate}
                        onChange={(e) => setLogDate(e.target.value)}
                        className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                      />
                    </label>
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-md text-light-on-surface">Time</span>
                      <select
                        value={logTimeSlot}
                        onChange={(e) => setLogTimeSlot(e.target.value)}
                        className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-sm"
                      >
                        <option value="">Not specified</option>
                        {TIME_SLOTS.map((slot) => (
                          <option key={slot} value={slot}>
                            {slot}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-md text-light-on-surface">Student name</span>
                      <select
                        value={logStudentId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setLogStudentId(id);
                          const st = initialStudents.find((s) => s.id === id);
                          setLogStudentName(st ? st.fullName : "");
                        }}
                        className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                      >
                        <option value="">-- Optional / General trip --</option>
                        {initialStudents.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.fullName} ({formatMobileDisplay(s.registerNumber)})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-md text-light-on-surface">Tutor / Driver</span>
                      <select
                        value={logDriverId}
                        onChange={(e) => setLogDriverId(e.target.value)}
                        className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                      >
                        {tutors.map((d) => (
                          <option key={d.id} value={d.id}>{d.fullName}</option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-md text-light-on-surface">Class details</span>
                      <input
                        type="text"
                        list="running-log-class-presets"
                        value={logClassDetails}
                        onChange={(e) => setLogClassDetails(e.target.value)}
                        placeholder="e.g. On-road Class 1/10"
                        className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                      />
                      <datalist id="running-log-class-presets">
                        {Array.from({ length: 10 }, (_, idx) => (
                          <option key={idx} value={`On-road Class ${idx + 1}/10`} />
                        ))}
                      </datalist>
                    </label>
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-md text-light-on-surface">Purpose</span>
                      <input
                        type="text"
                        required
                        value={purpose}
                        onChange={(e) => setPurpose(e.target.value)}
                        className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-gutter-sm">
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-md text-light-on-surface">Starting odometer</span>
                      <input
                        type="number"
                        required
                        min={0}
                        value={startOdo}
                        onChange={(e) => setStartOdo(e.target.value)}
                        className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-md tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-md text-light-on-surface">Ending odometer</span>
                      <input
                        id="trip-end-odo"
                        type="number"
                        required
                        min={0}
                        value={endOdo}
                        onChange={(e) => setEndOdo(e.target.value)}
                        className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-md tabular-nums"
                      />
                    </label>
                  </div>

                  <p className="font-mono text-mono-sm text-light-primary tabular-nums">
                    Calculated distance:{" "}
                    {Number(endOdo) >= Number(startOdo)
                      ? `${Number(endOdo) - Number(startOdo)} km`
                      : "Invalid (ending < starting)"}
                  </p>

                  <input
                    type="text"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Remarks / service notes"
                    className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                  />

                  <button
                    type="submit"
                    className="w-full py-gutter-sm px-gutter-md rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change"
                  >
                    Save trip log
                  </button>

                  {tripError && <p role="alert" className="font-label text-label-md text-light-error">{tripError}</p>}
                  {tripToast && <p role="status" className="font-label text-label-md text-success">{tripToast}</p>}
                </form>
              </section>
            </div>
          )}

          {/* Add Training Vehicle Popup Modal */}
          {addVehicleOpen && canManageVehicles && (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="add-vehicle-title"
              className="animate-backdrop-fade fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-gutter-md"
              onClick={() => setAddVehicleOpen(false)}
            >
              <section
                onClick={(e) => e.stopPropagation()}
                className="animate-modal-pop w-full max-w-2xl max-h-[90vh] bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-2xl overflow-hidden flex flex-col"
              >
                <header className="bg-gradient-to-r from-[#0B2E59] to-[#174680] text-white p-gutter-lg flex items-center justify-between gap-gutter-sm shrink-0">
                  <div>
                    <h2 id="add-vehicle-title" className="font-headline text-headline-sm text-white">
                      Add training vehicle
                    </h2>
                    <p className="font-body text-body-sm text-white/80">
                      {canUploadVehicleRc
                        ? "Upload vehicle photo and RC book alongside registration details"
                        : "Upload vehicle photo alongside registration details"}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Close add vehicle popup"
                    onClick={() => setAddVehicleOpen(false)}
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
                  </button>
                </header>
                <form onSubmit={handleAddVehicle} className="p-gutter-lg grid grid-cols-1 sm:grid-cols-2 gap-gutter-md items-end overflow-y-auto">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md">Registration no.</span>
                    <input
                      type="text"
                      required
                      value={newReg}
                      onChange={(e) => setNewReg(e.target.value)}
                      placeholder="TN 58 BT 3319"
                      className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-md"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md">Model</span>
                    <input
                      type="text"
                      required
                      value={newModel}
                      onChange={(e) => setNewModel(e.target.value)}
                      placeholder="Maruti Alto"
                      className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs sm:col-span-2">
                    <span className="font-label text-label-md">Current odometer (km)</span>
                    <input
                      type="number"
                      min={0}
                      required
                      value={newOdo}
                      onChange={(e) => setNewOdo(e.target.value)}
                      className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-md"
                    />
                  </label>
                  <CameraPhotoPicker
                    label="Vehicle photo"
                    accept="image/*"
                    value={newVehPhoto}
                    onChange={setNewVehPhoto}
                    defaultFacing="environment"
                  />
                  {canUploadVehicleRc && (
                    <CameraPhotoPicker
                      label="RC book (image / PDF)"
                      accept="image/*,.pdf"
                      value={newRcBook}
                      onChange={setNewRcBook}
                      defaultFacing="environment"
                    />
                  )}
                  <div className="sm:col-span-2 flex justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                    <button
                      type="button"
                      onClick={() => setAddVehicleOpen(false)}
                      className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low font-label text-label-md"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-gutter-lg py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container"
                    >
                      Save vehicle
                    </button>
                  </div>
                </form>
              </section>
            </div>
          )}
        </>
      )}

      {/* ==================== TUTORS & ATTENDANCE TAB ==================== */}
      {activeTab === "tutors" && (
        <div className="flex flex-col gap-gutter-lg">
          {/* Tutors & Attendance Overview Widgets */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-md items-stretch">
            <article
              style={{ animationDelay: "180ms" }}
              className="animate-fade-slide-up bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md shadow-sm hover:shadow-md transition-shadow duration-200 flex flex-col justify-between gap-gutter-sm"
            >
              <div className="flex items-center justify-between gap-gutter-sm">
                <div>
                  <h3 className="font-headline text-label-lg text-light-on-surface">Today&apos;s attendance</h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {formatDateDisplay(today)} instructor availability
                  </p>
                </div>
                <span className="w-9 h-9 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">fact_check</span>
                </span>
              </div>
              <div className="grid grid-cols-4 gap-gutter-xs text-center">
                <div className="rounded bg-emerald-50/70 p-gutter-xs border border-emerald-200/80">
                  <p className="font-mono text-label-lg text-emerald-800 tabular-nums">{presentTutorsCount}</p>
                  <p className="font-label text-[11px] text-emerald-700">Present</p>
                </div>
                <div className="rounded bg-sky-50/70 p-gutter-xs border border-sky-200/80">
                  <p className="font-mono text-label-lg text-sky-800 tabular-nums">{halfDayTutorsCount}</p>
                  <p className="font-label text-[11px] text-sky-700">Half day</p>
                </div>
                <div className="rounded bg-light-tertiary-container/50 p-gutter-xs border border-light-outline-variant/60">
                  <p className="font-mono text-label-lg text-light-on-surface tabular-nums">{permissionTutorsCount}</p>
                  <p className="font-label text-[11px] text-light-on-surface-variant">Permission</p>
                </div>
                <div className="rounded bg-amber-50/70 p-gutter-xs border border-amber-200/80">
                  <p className="font-mono text-label-lg text-amber-800 tabular-nums">{leaveTutorsCount}</p>
                  <p className="font-label text-[11px] text-amber-700">Leave</p>
                </div>
              </div>
            </article>

            <article
              style={{ animationDelay: "220ms" }}
              className="animate-fade-slide-up bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md shadow-sm hover:shadow-md transition-shadow duration-200 flex flex-col justify-between gap-gutter-sm"
            >
              <div className="flex items-center justify-between gap-gutter-sm">
                <div>
                  <h3 className="font-headline text-label-lg text-light-on-surface">Tutor DL &amp; photos</h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Instructor verification documents
                  </p>
                </div>
                <span className="w-9 h-9 rounded-md bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">verified_user</span>
                </span>
              </div>
              <div className="flex flex-col gap-2.5">
                <div>
                  <div className="flex items-center justify-between text-label-sm font-label mb-1">
                    <span className="text-light-on-surface-variant">Profile photos</span>
                    <span className="font-mono text-light-on-surface tabular-nums">
                      {tutorPhotosCount} / {tutors.length}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-light-surface-container overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0B2E59] transition-all duration-500"
                      style={{
                        width: `${tutors.length > 0 ? Math.round((tutorPhotosCount / tutors.length) * 100) : 0}%`,
                      }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between text-label-sm font-label mb-1">
                    <span className="text-light-on-surface-variant">Driving licence scans</span>
                    <span className="font-mono text-light-on-surface tabular-nums">
                      {tutorDlUploadedCount} / {tutors.length}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-light-surface-container overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                      style={{
                        width: `${tutors.length > 0 ? Math.round((tutorDlUploadedCount / tutors.length) * 100) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </article>

            <article
              style={{ animationDelay: "260ms" }}
              className="animate-fade-slide-up bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md shadow-sm hover:shadow-md transition-shadow duration-200 flex flex-col justify-between gap-gutter-sm"
            >
              <div className="flex items-center justify-between gap-gutter-sm">
                <div>
                  <h3 className="font-headline text-label-lg text-light-on-surface">Instructor roster</h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                    {filteredTutors.length} of {tutors.length} tutors in view
                  </p>
                </div>
                <span className="w-9 h-9 rounded-md bg-light-tertiary-container text-light-on-tertiary-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">groups</span>
                </span>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Update daily attendance directly in the table below or upload driving licence scans.
              </p>
              {canManageTutors && (
                <button
                  type="button"
                  onClick={() => setAddTutorOpen(true)}
                  className="self-start inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">person_add</span>
                  <span>Add new tutor</span>
                </button>
              )}
            </article>
          </section>

          {addTutorOpen && canManageTutors && (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="add-tutor-title"
              className="animate-backdrop-fade fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-gutter-md"
              onClick={() => setAddTutorOpen(false)}
            >
              <section
                onClick={(e) => e.stopPropagation()}
                className="animate-modal-pop w-full max-w-2xl max-h-[90vh] bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-2xl overflow-hidden flex flex-col"
              >
                <header className="bg-gradient-to-r from-[#0B2E59] to-[#174680] text-white p-gutter-lg flex items-center justify-between gap-gutter-sm shrink-0">
                  <div>
                    <h2 id="add-tutor-title" className="font-headline text-headline-sm text-white">Add tutor</h2>
                    <p className="font-body text-body-sm text-white/80">
                      Capture tutor profile, tutor photo, driving license number &amp; driving license photo
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Close add tutor popup"
                    onClick={() => setAddTutorOpen(false)}
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
                  </button>
                </header>
                <form onSubmit={handleAddTutor} className="p-gutter-lg grid grid-cols-1 sm:grid-cols-2 gap-gutter-md items-end overflow-y-auto">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md">Tutor name</span>
                    <input
                      type="text"
                      required
                      value={tutorName}
                      onChange={(e) => setTutorName(e.target.value)}
                      placeholder="Full name"
                      className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md">Role / Specialty</span>
                    <input
                      type="text"
                      required
                      value={tutorDesignation}
                      onChange={(e) => setTutorDesignation(e.target.value)}
                      placeholder="Senior Instructor"
                      className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md">Mobile number</span>
                    <input
                      type="tel"
                      required
                      value={tutorMobile}
                      onChange={(e) => setTutorMobile(e.target.value)}
                      placeholder="10-digit mobile"
                      className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-md"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md">Driving license number</span>
                    <input
                      type="text"
                      value={tutorDlNumber}
                      onChange={(e) => setTutorDlNumber(e.target.value)}
                      placeholder="TN58 20180004120"
                      className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-md"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs sm:col-span-2">
                    <span className="font-label text-label-md">Address</span>
                    <input
                      type="text"
                      value={tutorAddress}
                      onChange={(e) => setTutorAddress(e.target.value)}
                      placeholder="Residential address"
                      className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md"
                    />
                  </label>
                  <CameraPhotoPicker
                    label="Tutor photo"
                    accept="image/*"
                    value={tutorPhoto}
                    onChange={setTutorPhoto}
                    defaultFacing="user"
                  />
                  <CameraPhotoPicker
                    label="Driving license photo"
                    accept="image/*,.pdf"
                    value={tutorDlPhoto}
                    onChange={setTutorDlPhoto}
                    defaultFacing="environment"
                  />
                  <div className="sm:col-span-2 flex justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                    <button
                      type="button"
                      onClick={() => setAddTutorOpen(false)}
                      className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low font-label text-label-md"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-gutter-lg py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container"
                    >
                      Save tutor
                    </button>
                  </div>
                </form>
              </section>
            </div>
          )}

          <section
            style={{ animationDelay: "300ms" }}
            className="animate-fade-slide-up bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-sm overflow-hidden"
          >
            <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-headline-sm text-light-on-surface">
                  Tutors, driving licences &amp; attendance
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Mark today&apos;s status (Present, Leave, Half day leave, Permission) along with In time &amp; Out time
                </p>
              </div>
              {canManageTutors && (
                <div className="flex items-center gap-gutter-xs">
                  <button
                    type="button"
                    onClick={() => setAddTutorOpen(true)}
                    className="px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container"
                  >
                    + Add tutor
                  </button>
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-gutter-lg py-gutter-sm font-label text-label-md text-light-on-surface-variant">Tutor</th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">Role</th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">Driving license</th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Today&apos;s attendance</th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">In time</th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Out time</th>
                    {canManageTutors && (
                      <th className="px-gutter-lg py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredTutors.map((t) => {
                    const att = todayAtt.find((a) => a.staffId === t.id);
                    const attStatus = normalizeAttendanceStatus(att?.status);
                    const inTime = att?.checkIn || "";
                    const outTime = att?.checkOut || "";
                    const durationLabel = calculateTimeDurationLabel(inTime, outTime);
                    const initials = t.fullName
                      .split(" ")
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((p) => p[0]?.toUpperCase() || "")
                      .join("");
                    return (
                      <React.Fragment key={t.id}>
                        <tr className="hover:bg-light-surface-container-low">
                          <td className="px-gutter-lg py-gutter-md whitespace-nowrap">
                            <div className="flex items-center gap-gutter-sm">
                              {t.photoUrl ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewDoc({
                                      title: `Tutor Photo · ${t.fullName}`,
                                      url: t.photoUrl!,
                                    })
                                  }
                                  className="w-10 h-10 rounded-full overflow-hidden border border-light-outline-variant shrink-0"
                                >
                                  <img
                                    src={t.photoUrl}
                                    alt={t.fullName}
                                    className="w-full h-full object-cover"
                                  />
                                </button>
                              ) : (
                                <span className="w-10 h-10 rounded-full bg-light-secondary-container text-light-primary flex items-center justify-center font-label text-label-md shrink-0">
                                  {initials}
                                </span>
                              )}
                              <div>
                                <p className="font-label text-label-lg text-light-on-surface">{t.fullName}</p>
                                <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                                  {formatMobileDisplay(t.mobile)}
                                </p>
                                {t.address && (
                                  <p className="font-body text-body-sm text-light-on-surface-variant whitespace-normal max-w-xs">
                                    {t.address}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface-variant whitespace-nowrap">
                            {t.designation}
                          </td>
                          <td className="px-gutter-md py-gutter-md whitespace-nowrap">
                            <div className="flex items-center gap-gutter-xs">
                              {t.drivingLicenseNumber && (
                                <span className="font-mono text-mono-sm text-light-on-surface">
                                  {t.drivingLicenseNumber}
                                </span>
                              )}
                              {t.drivingLicensePhotoUrl ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewDoc({
                                      title: `Driving License · ${t.fullName}`,
                                      url: t.drivingLicensePhotoUrl!,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-gutter-xs py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-primary hover:bg-light-surface-container"
                                >
                                  <span className="material-symbols-outlined text-[14px]">badge</span>
                                  <span>View DL</span>
                                </button>
                              ) : (
                                <span className="font-body text-body-sm text-light-on-surface-variant">
                                  {t.drivingLicenseNumber ? "" : "No DL photo"}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-gutter-md py-gutter-md whitespace-nowrap">
                            <select
                              aria-label={`Today's attendance for ${t.fullName}`}
                              value={attStatus}
                              onChange={(e) =>
                                handleChangeAttendance(
                                  t,
                                  e.target.value as AttendanceStatus,
                                  undefined,
                                  undefined
                                )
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
                          <td className="px-gutter-md py-gutter-md whitespace-nowrap">
                            <div className="flex flex-col gap-0.5">
                              <input
                                type="time"
                                aria-label={`In time for ${t.fullName}`}
                                value={inTime}
                                onChange={(e) =>
                                  handleChangeAttendance(
                                    t,
                                    attStatus,
                                    e.target.value,
                                    outTime
                                  )
                                }
                                className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-2 py-1 font-mono text-mono-sm text-light-on-surface tabular-nums"
                              />
                              <span className="font-mono text-[11px] text-light-on-surface-variant">
                                {inTime ? `In: ${formatTimeDisplay(inTime)}` : "Not marked"}
                              </span>
                            </div>
                          </td>
                          <td className="px-gutter-md py-gutter-md whitespace-nowrap">
                            <div className="flex flex-col gap-0.5">
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="time"
                                  aria-label={`Out time for ${t.fullName}`}
                                  value={outTime}
                                  onChange={(e) =>
                                    handleChangeAttendance(
                                      t,
                                      attStatus,
                                      inTime,
                                      e.target.value
                                    )
                                  }
                                  className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-2 py-1 font-mono text-mono-sm text-light-on-surface tabular-nums"
                                />
                                {durationLabel && (
                                  <span className="px-1.5 py-0.5 rounded bg-light-secondary-container text-light-primary font-mono text-[11px] tabular-nums">
                                    {durationLabel}
                                  </span>
                                )}
                              </div>
                              <span className="font-mono text-[11px] text-light-on-surface-variant">
                                {outTime ? `Out: ${formatTimeDisplay(outTime)}` : "Pending"}
                              </span>
                            </div>
                          </td>
                          {canManageTutors && (
                            <td className="px-gutter-lg py-gutter-md text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-gutter-xs">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingTutorId(editingTutorId === t.id ? null : t.id);
                                    setEditTutorDlNum(t.drivingLicenseNumber || "");
                                  }}
                                  className="px-gutter-xs py-1 rounded border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container"
                                >
                                  Upload
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveTutor(t)}
                                  className="px-gutter-sm py-1 rounded border border-red-300 bg-red-50 text-red-800 font-label text-label-sm hover:bg-red-100"
                                >
                                  Remove
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                        {editingTutorId === t.id && (
                          <tr className="bg-light-surface-container-low">
                            <td colSpan={canManageTutors ? 7 : 6} className="px-gutter-lg py-gutter-md">
                              <form onSubmit={handleUpdateTutorFiles} className="grid grid-cols-1 sm:grid-cols-4 gap-gutter-sm items-end">
                                <label className="flex flex-col gap-gutter-xs">
                                  <span className="font-label text-label-sm">DL number</span>
                                  <input
                                    type="text"
                                    value={editTutorDlNum}
                                    onChange={(e) => setEditTutorDlNum(e.target.value)}
                                    placeholder="TN58 ..."
                                    className="rounded border border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-sm"
                                  />
                                </label>
                                <CameraPhotoPicker
                                  label="Tutor photo"
                                  accept="image/*"
                                  value={editTutorPhoto}
                                  onChange={setEditTutorPhoto}
                                  defaultFacing="user"
                                  compact
                                />
                                <CameraPhotoPicker
                                  label="Driving license photo"
                                  accept="image/*,.pdf"
                                  value={editTutorDlPhoto}
                                  onChange={setEditTutorDlPhoto}
                                  defaultFacing="environment"
                                  compact
                                />
                                <button
                                  type="submit"
                                  className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container"
                                >
                                  Save tutor files
                                </button>
                              </form>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Lightbox Modal for Viewing Uploaded Photos / RC / DL */}
      {previewDoc && (
        <div
          className="animate-backdrop-fade fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-gutter-lg"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="animate-modal-pop bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-2xl max-w-2xl w-full p-gutter-lg flex flex-col gap-gutter-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-gutter-sm">
              <h3 className="font-headline text-headline-sm text-light-on-surface">
                {previewDoc.title}
              </h3>
              <div className="flex items-center gap-gutter-sm">
                <a
                  href={previewDoc.url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-gutter-sm py-1 rounded border border-light-outline-variant font-label text-label-sm text-light-primary hover:bg-light-surface-container"
                >
                  Open in new tab
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="text-light-on-surface-variant hover:text-light-on-surface"
                >
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>
            </div>
            <div className="max-h-[70vh] overflow-auto rounded border border-light-outline-variant bg-light-surface-container-low flex items-center justify-center p-gutter-sm">
              {previewDoc.url.toLowerCase().includes(".pdf") ? (
                <iframe src={previewDoc.url} className="w-full h-[60vh]" title={previewDoc.title} />
              ) : (
                <img
                  src={previewDoc.url}
                  alt={previewDoc.title}
                  className="max-h-[65vh] w-auto object-contain rounded"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </CrmShell>
  );
}
