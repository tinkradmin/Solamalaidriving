"use client";

import React, { useState } from "react";
import { CrmShell } from "@/components/CrmShell";
import { SessionUser } from "@/lib/auth/session";
import {
  AttendanceStatus,
  StaffAttendanceRecord,
  StaffMember,
  Vehicle,
  VehicleLog,
} from "@/types/crm";
import {
  ATTENDANCE_OPTIONS,
  formatDateDisplay,
  formatMobileDisplay,
  normalizeAttendanceStatus,
} from "@/lib/format";

interface UploadedFileState {
  fileName: string;
  fileType: string;
  base64Content: string;
}

function readFileAsBase64(
  file: File | undefined,
  onDone: (res: UploadedFileState | null) => void
) {
  if (!file) {
    onDone(null);
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    onDone({
      fileName: file.name,
      fileType: file.type || "application/octet-stream",
      base64Content: typeof reader.result === "string" ? reader.result : "",
    });
  };
  reader.readAsDataURL(file);
}

interface VehiclesClientProps {
  user: SessionUser;
  today: string;
  initialTab?: "vehicles" | "tutors";
  initialVehicles: Vehicle[];
  initialLogs: VehicleLog[];
  initialTutors: StaffMember[];
  initialAttendance: StaffAttendanceRecord[];
}

export function VehiclesClient({
  user,
  today,
  initialTab = "vehicles",
  initialVehicles,
  initialLogs,
  initialTutors,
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
  const [logVehicleId, setLogVehicleId] = useState(initialVehicles[0]?.id || "");
  const [logDriverId, setLogDriverId] = useState(
    initialTutors.find((d) => d.isTutor)?.id || initialTutors[0]?.id || ""
  );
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

  const canManageTutors = user.role === "manager";
  const canManageVehicles = user.role === "manager";
  const canUpdateVehicleStatus = user.role === "admin" || user.role === "manager";
  const canUploadVehiclePhoto = canManageVehicles;
  const canUploadVehicleRc = user.role === "manager";
  const todayAtt = attendance.filter((a) => a.attendanceDate === today);
  const presentTutorsCount = todayAtt.filter((a) => {
    const status = normalizeAttendanceStatus(a.status);
    return status === "Present" || status === "Half day leave" || status === "Permission";
  }).length;
  const activeVehiclesCount = vehicles.filter((v) => v.status === "Active").length;
  const todayKm = logs
    .filter((l) => l.logDate === today)
    .reduce((sum, l) => sum + l.distanceKm, 0);

  function onSelectLogVehicle(id: string) {
    setLogVehicleId(id);
    const v = vehicles.find((item) => item.id === id);
    if (v) {
      setStartOdo(String(v.currentOdometer));
      setEndOdo(String(v.currentOdometer + 40));
    }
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
    setRemarks("");
    setTripToast(`Trip distance (${data.log.distanceKm} km) recorded.`);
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

  async function handleChangeAttendance(member: StaffMember, next: AttendanceStatus) {
    const previousAttendance = attendance;
    setAttendance((prev) => {
      const exists = prev.some(
        (a) => a.staffId === member.id && a.attendanceDate === today
      );
      if (exists) {
        return prev.map((a) =>
          a.staffId === member.id && a.attendanceDate === today
            ? { ...a, status: next }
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
          checkIn: "",
          checkOut: "",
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
      {/* Section Switcher Cards */}
      <section aria-label="Vehicles and tutors navigation" className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md items-stretch">
        <button
          type="button"
          onClick={() => setActiveTab("vehicles")}
          className={`h-full text-left bg-light-surface-container-lowest rounded-md p-gutter-md flex items-center gap-gutter-md transition-colors duration-state-change ${
            activeTab === "vehicles"
              ? "border-2 border-light-primary"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">directions_car</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              Vehicles ({vehicles.length})
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              {activeVehiclesCount} active · {todayKm} km today
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("tutors")}
          className={`h-full text-left bg-light-surface-container-lowest rounded-md p-gutter-md flex items-center gap-gutter-md transition-colors duration-state-change ${
            activeTab === "tutors"
              ? "border-2 border-light-primary"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded bg-success-container text-on-success-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">badge</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              Tutors ({tutors.length})
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              {presentTutorsCount}/{tutors.length} present today
            </p>
          </div>
        </button>
      </section>

      {bannerToast && (
        <div role="status" className="p-gutter-sm rounded bg-success-container text-on-success-container font-label text-label-md">
          {bannerToast}
        </div>
      )}
      {bannerError && (
        <div role="alert" className="p-gutter-sm rounded bg-light-error-container text-light-on-error-container font-label text-label-md">
          {bannerError}
        </div>
      )}

      {/* ==================== VEHICLES TAB ==================== */}
      {activeTab === "vehicles" && (
        <>
          {addVehicleOpen && canManageVehicles && (
            <section className="bg-light-surface-container-lowest border border-light-primary rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-headline text-headline-sm text-light-on-surface">Add training vehicle</h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {canUploadVehicleRc
                      ? "Upload vehicle photo and RC book alongside registration details"
                      : "Upload vehicle photo alongside registration details"}
                  </p>
                </div>
                <button type="button" onClick={() => setAddVehicleOpen(false)} className="text-light-on-surface-variant">
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>
              <form onSubmit={handleAddVehicle} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-end">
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
                <label className="flex flex-col gap-gutter-xs">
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
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md">Vehicle photo</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => readFileAsBase64(e.target.files?.[0], setNewVehPhoto)}
                    className="font-body text-body-sm text-light-on-surface-variant"
                  />
                </label>
                {canUploadVehicleRc && (
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md">RC book (image / PDF)</span>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      onChange={(e) => readFileAsBase64(e.target.files?.[0], setNewRcBook)}
                      className="font-body text-body-sm text-light-on-surface-variant"
                    />
                  </label>
                )}
                <button
                  type="submit"
                  className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container"
                >
                  Save vehicle
                </button>
              </form>
            </section>
          )}

          {/* Fleet + Running Logs Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
            <div className="lg:col-span-8 flex flex-col gap-gutter-lg">
              <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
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
                                    <label className="flex flex-col gap-gutter-xs">
                                      <span className="font-label text-label-sm">Update vehicle photo</span>
                                      <input
                                        type="file"
                                        accept="image/*"
                                        onChange={(e) => readFileAsBase64(e.target.files?.[0], setEditVehPhoto)}
                                        className="font-body text-body-sm"
                                      />
                                    </label>
                                  )}
                                  {canUploadVehicleRc && (
                                    <label className="flex flex-col gap-gutter-xs">
                                      <span className="font-label text-label-sm">Update RC book (image / PDF)</span>
                                      <input
                                        type="file"
                                        accept="image/*,.pdf"
                                        onChange={(e) => readFileAsBase64(e.target.files?.[0], setEditRcBook)}
                                        className="font-body text-body-sm"
                                      />
                                    </label>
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
              <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
                <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div>
                    <h2 className="font-headline text-headline-sm text-light-on-surface">Running logs</h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Total distance in view:{" "}
                      <strong className="font-mono">
                        {filteredLogs.reduce((s, l) => s + l.distanceKm, 0)} km
                      </strong>
                    </p>
                  </div>
                  <select
                    value={vehicleFilter}
                    onChange={(e) => setVehicleFilter(e.target.value)}
                    aria-label="Filter logs by vehicle"
                    className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-sm py-1"
                  >
                    <option value="all">All vehicles</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>{v.registrationNumber}</option>
                    ))}
                  </select>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                      <tr>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">Date &amp; vehicle</th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">Tutor</th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">Odometer</th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right">Distance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                      {filteredLogs.map((l) => (
                        <tr key={l.id} className="hover:bg-light-surface-container-low">
                          <td className="px-gutter-md py-gutter-sm">
                            <p className="font-mono text-mono-sm text-light-on-surface">{l.registrationNumber}</p>
                            <p className="font-body text-body-sm text-light-on-surface-variant">
                              {formatDateDisplay(l.logDate)} · {l.purpose}
                            </p>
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
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>

            {/* Right 4 Cols: Add Running Entry */}
            <section className="lg:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <header>
                <h2 className="font-headline text-headline-sm text-light-on-surface">Add running entry</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Ending odometer must be greater than or equal to starting odometer
                </p>
              </header>

              <form onSubmit={handleSaveLog} className="flex flex-col gap-gutter-sm">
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

                <div className="grid grid-cols-2 gap-gutter-sm">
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
        </>
      )}

      {/* ==================== TUTORS & ATTENDANCE TAB ==================== */}
      {activeTab === "tutors" && (
        <div className="flex flex-col gap-gutter-lg">
          {addTutorOpen && canManageTutors && (
            <section className="bg-light-surface-container-lowest border border-light-primary rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-headline text-headline-sm text-light-on-surface">Add tutor</h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Capture tutor profile, tutor photo, driving license number &amp; driving license photo
                  </p>
                </div>
                <button type="button" onClick={() => setAddTutorOpen(false)} className="text-light-on-surface-variant">
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>
              <form onSubmit={handleAddTutor} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md items-end">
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
                  <span className="font-label text-label-md">Address</span>
                  <input
                    type="text"
                    value={tutorAddress}
                    onChange={(e) => setTutorAddress(e.target.value)}
                    placeholder="Residential address"
                    className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md"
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
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md">Tutor photo</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => readFileAsBase64(e.target.files?.[0], setTutorPhoto)}
                    className="font-body text-body-sm text-light-on-surface-variant"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md">Driving license photo</span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(e) => readFileAsBase64(e.target.files?.[0], setTutorDlPhoto)}
                    className="font-body text-body-sm text-light-on-surface-variant"
                  />
                </label>
                <button
                  type="submit"
                  className="sm:col-span-2 lg:col-span-3 justify-self-start px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container"
                >
                  Save tutor
                </button>
              </form>
            </section>
          )}

          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-headline-sm text-light-on-surface">
                  Tutors, driving licences &amp; attendance
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Select today&apos;s attendance: Present, Leave, Half day leave, or Permission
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
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">Today&apos;s attendance</th>
                    {canManageTutors && (
                      <th className="px-gutter-lg py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredTutors.map((t) => {
                    const att = todayAtt.find((a) => a.staffId === t.id);
                    const attStatus = normalizeAttendanceStatus(att?.status);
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
                          <td className="px-gutter-md py-gutter-md">
                            <select
                              aria-label={`Today's attendance for ${t.fullName}`}
                              value={attStatus}
                              onChange={(e) =>
                                handleChangeAttendance(t, e.target.value as AttendanceStatus)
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
                            <td colSpan={5} className="px-gutter-lg py-gutter-md">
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
                                <label className="flex flex-col gap-gutter-xs">
                                  <span className="font-label text-label-sm">Tutor photo</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) => readFileAsBase64(e.target.files?.[0], setEditTutorPhoto)}
                                    className="font-body text-body-sm"
                                  />
                                </label>
                                <label className="flex flex-col gap-gutter-xs">
                                  <span className="font-label text-label-sm">Driving license photo</span>
                                  <input
                                    type="file"
                                    accept="image/*,.pdf"
                                    onChange={(e) => readFileAsBase64(e.target.files?.[0], setEditTutorDlPhoto)}
                                    className="font-body text-body-sm"
                                  />
                                </label>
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
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-gutter-lg"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md max-w-2xl w-full p-gutter-lg flex flex-col gap-gutter-md"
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
