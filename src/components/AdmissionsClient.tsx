"use client";

import React, { useEffect, useState } from "react";
import { CrmShell } from "@/components/CrmShell";
import { CameraPhotoPicker, UploadedFileState } from "@/components/CameraPhotoPicker";
import { StatusBadge } from "@/components/StatusBadge";
import { SessionUser } from "@/lib/auth/session";
import {
  Admission,
  ClassBooking,
  CourseProgress,
  FeePayment,
  PaymentMode,
  SchoolSettings,
  Student,
} from "@/types/crm";
import {
  formatDateDisplay,
  formatINR,
  formatMobileDisplay,
  getInitials,
} from "@/lib/format";

interface AdmissionsClientProps {
  user: SessionUser;
  today: string;
  initialStudents: Student[];
  initialAdmissions: Admission[];
  initialPayments: FeePayment[];
  progressList: CourseProgress[];
  bookings: ClassBooking[];
  schoolSettings?: SchoolSettings;
}

export function AdmissionsClient({
  user,
  today,
  initialStudents,
  initialAdmissions,
  initialPayments,
  progressList,
  bookings,
  schoolSettings,
}: AdmissionsClientProps) {
  const [students, setStudents] = useState<Student[]>(initialStudents);
  const [admissions, setAdmissions] = useState<Admission[]>(initialAdmissions);
  const [payments, setPayments] = useState<FeePayment[]>(initialPayments);
  const [savingEdit, setSavingEdit] = useState(false);
  const [savingPayment, setSavingPayment] = useState(false);

  const [search, setSearch] = useState("");
  const [feeFilter, setFeeFilter] = useState<"all" | "due" | "paid">("all");
  const [selectedStudentId, setSelectedStudentId] = useState(
    initialStudents[0]?.id || ""
  );

  useEffect(() => {
    setStudents(initialStudents);
  }, [initialStudents]);

  useEffect(() => {
    setAdmissions(initialAdmissions);
  }, [initialAdmissions]);

  useEffect(() => {
    setPayments(initialPayments);
  }, [initialPayments]);

  // Payment form state
  const selectedStudent =
    students.find((s) => s.id === selectedStudentId) || students[0];
  const selectedAdmission = admissions.find(
    (a) => a.studentId === selectedStudent?.id
  );
  const selectedProgress = progressList.find(
    (p) => p.studentId === selectedStudent?.id
  );
  const studentPayments = payments.filter(
    (p) => p.studentId === selectedStudent?.id
  );
  const studentBookings = bookings.filter(
    (b) => b.studentId === selectedStudent?.id
  );

  const [payAmount, setPayAmount] = useState(
    String(selectedAdmission?.balance || 0)
  );
  useEffect(() => {
    if (selectedAdmission) {
      setPayAmount(String(selectedAdmission.balance));
    }
  }, [selectedAdmission]);
  const [payMode, setPayMode] = useState<PaymentMode>("UPI / GPay");
  const [payRef, setPayRef] = useState("");
  const [payRemarks, setPayRemarks] = useState("");
  const [payToast, setPayToast] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);

  // Edit student details state
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState(selectedStudent?.fullName || "");
  const [editMobile, setEditMobile] = useState(selectedStudent?.mobile || "");
  const [editAddress, setEditAddress] = useState(selectedStudent?.address || "");
  const [editEmail, setEditEmail] = useState(selectedStudent?.email || "");
  const [editStatus, setEditStatus] = useState<Student["status"]>(
    selectedStudent?.status || "Active"
  );
  const [editPhoto, setEditPhoto] = useState<UploadedFileState | null>(null);
  const [removeCurrentPhoto, setRemoveCurrentPhoto] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editToast, setEditToast] = useState<string | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingStudent, setDeletingStudent] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteToast, setDeleteToast] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!detailOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setDetailOpen(false);
        setEditOpen(false);
        setDeleteConfirmOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [detailOpen]);

  function selectStudent(stu: Student) {
    setSelectedStudentId(stu.id);
    const adm = admissions.find((a) => a.studentId === stu.id);
    setPayAmount(String(adm?.balance ?? 0));
    setPayToast(null);
    setPayError(null);
    setEditOpen(false);
    setEditPhoto(null);
    setRemoveCurrentPhoto(false);
    setEditError(null);
    setEditToast(null);
    setDeleteConfirmOpen(false);
    setDeleteError(null);
    setDeleteToast(null);
    setDetailOpen(true);
  }

  function openEditStudent(stu: Student) {
    setEditName(stu.fullName);
    setEditMobile(stu.mobile);
    setEditAddress(stu.address);
    setEditEmail(stu.email || "");
    setEditStatus(stu.status);
    setEditPhoto(null);
    setRemoveCurrentPhoto(false);
    setEditError(null);
    setEditToast(null);
    setDeleteConfirmOpen(false);
    setEditOpen(true);
  }

  async function handleDeleteSelectedStudent() {
    if (!selectedStudent) return;
    const targetId = selectedStudent.id;
    const targetName = selectedStudent.fullName;
    setDeletingStudent(true);
    setDeleteError(null);
    try {
      const res = await fetch(
        `/api/admissions?studentId=${encodeURIComponent(targetId)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        setDeleteError(data.error || "Unable to delete student");
        return;
      }
      const nextStudents = students.filter((s) => s.id !== targetId);
      setStudents(nextStudents);
      setAdmissions((prev) => prev.filter((a) => a.studentId !== targetId));
      setPayments((prev) => prev.filter((p) => p.studentId !== targetId));
      setSelectedStudentId(nextStudents[0]?.id || "");
      setDeleteConfirmOpen(false);
      setEditOpen(false);
      setDetailOpen(false);
      setDeleteToast(`Deleted student ${targetName}.`);
    } catch {
      setDeleteError("Network error while deleting student.");
    } finally {
      setDeletingStudent(false);
    }
  }

  async function handleSaveStudentEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedStudent) return;
    setEditError(null);
    setEditToast(null);
    setSavingEdit(true);

    try {
      const res = await fetch("/api/admissions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: selectedStudent.id,
          fullName: editName,
          mobile: editMobile,
          address: editAddress,
          email: editEmail,
          status: editStatus,
          photo: editPhoto || undefined,
          removePhoto: removeCurrentPhoto,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEditError(data.error || "Unable to update student details");
        return;
      }

      setStudents((prev) =>
        prev.map((s) => (s.id === data.student.id ? data.student : s))
      );
      setPayments((prev) =>
        prev.map((p) =>
          p.studentId === data.student.id
            ? {
                ...p,
                studentName: data.student.fullName,
                registerNumber: data.student.registerNumber,
              }
            : p
        )
      );
      setEditPhoto(null);
      setRemoveCurrentPhoto(false);
      setEditOpen(false);
      setEditToast("Student details updated.");
    } catch {
      setEditError("Network error while updating student details.");
    } finally {
      setSavingEdit(false);
    }
  }

  const totalPendingAmount = admissions.reduce((s, a) => s + a.balance, 0);
  const dueStudentsCount = admissions.filter((a) => a.balance > 0).length;

  const filteredStudents = students.filter((stu) => {
    const adm = admissions.find((a) => a.studentId === stu.id);
    const q = search.trim().toLowerCase();
    const matchesQ =
      !q ||
      stu.fullName.toLowerCase().includes(q) ||
      stu.registerNumber.toLowerCase().includes(q) ||
      stu.mobile.includes(q) ||
      (stu.email || "").toLowerCase().includes(q);
    if (!matchesQ) return false;
    if (feeFilter === "due") return (adm?.balance ?? 0) > 0;
    if (feeFilter === "paid") return (adm?.balance ?? 0) === 0;
    return true;
  });

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedStudent) return;
    setPayToast(null);
    setPayError(null);
    setSavingPayment(true);

    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: selectedStudent.id,
          amount: Number(payAmount),
          paymentMode: payMode,
          referenceNumber: payRef,
          remarks: payRemarks,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPayError(data.error || "Unable to record payment");
        return;
      }
      setPayments((prev) => [data.payment, ...prev]);
      setAdmissions((prev) =>
        prev.map((a) => (a.id === data.admission.id ? data.admission : a))
      );
      setPayAmount(String(data.admission.balance));
      setPayRef("");
      setPayRemarks("");
      setPayToast(`Receipt ${data.payment.receiptNumber} recorded & linked to income ledger.`);
    } catch {
      setPayError("Network error while recording payment.");
    } finally {
      setSavingPayment(false);
    }
  }

  return (
    <CrmShell
      title="Admissions & fees"
      subtitle={`${formatDateDisplay(today)} · Student records & fee balances (admitted via Enquiries)`}
      user={user}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search register no. or name..."
    >
      {/* Quick-Action Cards */}
      <section aria-label="Quick actions" className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md items-stretch">
        <button
          type="button"
          onClick={() => setFeeFilter("paid")}
          className={`h-full text-left bg-light-surface-container-lowest shadow-sm hover:shadow-md hover:-translate-y-0.5 rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-state-change ${
            feeFilter === "paid"
              ? "border-2 border-light-primary ring-2 ring-light-primary/15"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">verified</span>
          </span>
          <div className="min-w-0">
            <p className="font-headline text-label-lg text-light-on-surface">Fully paid ({students.length - dueStudentsCount})</p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Zero balance students</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFeeFilter("due")}
          className={`h-full text-left bg-light-surface-container-lowest shadow-sm hover:shadow-md hover:-translate-y-0.5 rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-state-change ${
            feeFilter === "due"
              ? "border-2 border-light-primary ring-2 ring-light-primary/15"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">pending_actions</span>
          </span>
          <div className="min-w-0">
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              Balance due ({dueStudentsCount})
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              Filter {formatINR(totalPendingAmount)} pending
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFeeFilter("all")}
          className={`h-full text-left bg-light-surface-container-lowest shadow-sm hover:shadow-md hover:-translate-y-0.5 rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-state-change ${
            feeFilter === "all"
              ? "border-2 border-light-primary ring-2 ring-light-primary/15"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded-md bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">school</span>
          </span>
          <div className="min-w-0">
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              Show all ({students.length})
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">View full student register</p>
          </div>
        </button>
      </section>

      {/* Student Register Table */}
      {deleteToast && (
        <p
          role="status"
          className="rounded border border-emerald-300 bg-emerald-50 px-gutter-md py-gutter-sm font-label text-label-md text-emerald-900"
        >
          {deleteToast}
        </p>
      )}
      <section className="w-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-sm overflow-hidden">
          <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant bg-light-surface-container-low/50 flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                Student register &amp; fee ledger
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Click any student row to open details, edit/delete, or record a fee payment
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-gutter-xs">
              <span className="px-2.5 py-1 rounded-full bg-white border border-light-outline-variant font-label text-label-sm text-light-on-surface tabular-nums">
                Showing {filteredStudents.length} students
              </span>
              <a
                href="/api/reports/excel?scope=student_tracker"
                download
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#01677C] text-white hover:opacity-90 font-label text-label-sm transition-opacity whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  download
                </span>
                <span>Export Student Tracker</span>
              </a>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Student &amp; reg. no.</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Course</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Paid / Total</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Balance</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Status</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredStudents.map((stu) => {
                  const adm = admissions.find((a) => a.studentId === stu.id);
                  const active = detailOpen && selectedStudent?.id === stu.id;
                  const balance = adm?.balance ?? 0;
                  return (
                    <tr
                      key={stu.id}
                      onClick={() => selectStudent(stu)}
                      className={`cursor-pointer transition-colors duration-state-change ${
                        active
                          ? "bg-light-secondary-container/50 border-l-4 border-l-light-primary"
                          : "hover:bg-light-surface-container-low/75"
                      }`}
                    >
                      <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                        <div className="flex items-center gap-gutter-sm">
                          {stu.photoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={stu.photoUrl}
                              alt={stu.fullName}
                              className="w-8 h-8 rounded-full object-cover border border-light-outline-variant shrink-0"
                            />
                          ) : (
                            <span
                              className={`w-8 h-8 rounded-full flex items-center justify-center font-label text-label-sm shrink-0 ${
                                active
                                  ? "bg-light-primary text-light-on-primary"
                                  : "bg-light-secondary-container text-light-primary"
                              }`}
                            >
                              {getInitials(stu.fullName)}
                            </span>
                          )}
                          <div>
                            <p className="font-label text-label-lg text-light-on-surface">{stu.fullName}</p>
                            <p className="font-mono text-mono-sm text-light-primary tabular-nums">
                              {formatMobileDisplay(stu.registerNumber)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface whitespace-nowrap">
                        {adm?.courseName || "—"}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface tabular-nums whitespace-nowrap">
                        {formatINR(adm?.amountPaid ?? 0)} / {formatINR(adm?.totalPayable ?? 0)}
                      </td>
                      <td
                        className={`px-gutter-md py-gutter-sm font-label text-label-lg tabular-nums whitespace-nowrap ${
                          balance > 0 ? "text-warning" : "text-success"
                        }`}
                      >
                        {formatINR(balance)}
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <StatusBadge
                          label={balance > 0 ? "Balance due" : "Paid"}
                          tone={balance > 0 ? "warning" : "success"}
                        />
                      </td>
                      <td className="px-gutter-md py-gutter-sm text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            selectStudent(stu);
                          }}
                          className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded border border-light-outline-variant bg-white text-light-primary font-label text-label-sm hover:bg-light-secondary-container/40 transition-colors"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            open_in_new
                          </span>
                          <span>Details</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredStudents.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-gutter-lg py-gutter-xl text-center font-body text-body-md text-light-on-surface-variant"
                    >
                      No students match the selected filter or search.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
      </section>

      {/* Student 360 Profile & Fee Receipt Popup Modal */}
      {detailOpen && selectedStudent && selectedAdmission && (
        <div
          className="animate-backdrop-fade fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-gutter-md"
          onClick={() => {
            setDetailOpen(false);
            setEditOpen(false);
            setDeleteConfirmOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={`Student details for ${selectedStudent.fullName}`}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop w-full max-w-2xl max-h-[90vh] bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-2xl overflow-hidden flex flex-col"
          >
            <header className="bg-gradient-to-r from-[#0B2E59] to-[#174680] text-white p-gutter-lg flex items-start justify-between gap-gutter-sm shrink-0">
              <div className="flex items-center gap-gutter-sm min-w-0">
                {selectedStudent.photoUrl ? (
                  <button
                    type="button"
                    onClick={() => setPreviewPhotoUrl(selectedStudent.photoUrl || null)}
                    title="View full photo"
                    className="shrink-0 rounded-full overflow-hidden border-2 border-white/40 hover:border-white transition-colors"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={selectedStudent.photoUrl}
                      alt={selectedStudent.fullName}
                      className="w-12 h-12 object-cover"
                    />
                  </button>
                ) : (
                  <span className="w-11 h-11 rounded-full bg-white/15 border border-white/25 text-white font-headline text-label-lg flex items-center justify-center shrink-0">
                    {getInitials(selectedStudent.fullName)}
                  </span>
                )}
                <div className="min-w-0">
                  <h2 className="font-headline text-headline-sm text-white truncate">
                    {selectedStudent.fullName}
                  </h2>
                  <p className="font-mono text-mono-md text-white/90 tabular-nums">
                    Reg. {formatMobileDisplay(selectedStudent.registerNumber)} · {selectedAdmission.courseName}
                  </p>
                  <p className="font-body text-body-sm text-white/75 mt-0.5">
                    {selectedStudent.address}
                    {selectedStudent.email ? ` · ${selectedStudent.email}` : ""} · Admitted {formatDateDisplay(selectedStudent.admissionDate)}
                    {selectedStudent.enquiryId ? " · Converted from enquiry" : ""}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-gutter-xs shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    editOpen ? setEditOpen(false) : openEditStudent(selectedStudent)
                  }
                  className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded border border-white/25 bg-white/15 font-label text-label-sm text-white hover:bg-white/25"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">edit</span>
                  <span>{editOpen ? "Close" : "Edit"}</span>
                </button>
                {(user.role === "manager" || user.role === "owner") && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditOpen(false);
                      setDeleteError(null);
                      setDeleteConfirmOpen((prev) => !prev);
                    }}
                    className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded border border-red-300/60 bg-red-500/80 font-label text-label-sm text-white hover:bg-red-600"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">delete</span>
                    <span>Delete</span>
                  </button>
                )}
                <StatusBadge
                  label={
                    selectedAdmission.balance === 0
                      ? "Paid"
                      : `${formatINR(selectedAdmission.balance)} due`
                  }
                  tone={selectedAdmission.balance === 0 ? "success" : "warning"}
                />
                <button
                  type="button"
                  aria-label="Close student details popup"
                  onClick={() => {
                    setDetailOpen(false);
                    setEditOpen(false);
                    setDeleteConfirmOpen(false);
                  }}
                  className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-white/15 hover:bg-white/25 text-white transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            </header>
            <div className="p-gutter-lg overflow-y-auto flex-1 flex flex-col gap-gutter-md">

            {(user.role === "manager" || user.role === "owner") && deleteConfirmOpen && (
              <div className="border border-red-300 rounded p-gutter-md bg-red-50/80 flex flex-col gap-gutter-sm">
                <p className="font-headline text-label-lg text-red-900">
                  Delete {selectedStudent.fullName}?
                </p>
                <p className="font-body text-body-sm text-red-800">
                  This permanently deletes this student&apos;s profile, admission, fee receipts, class schedule, and LLR/DL progress.
                </p>
                {deleteError && (
                  <p role="alert" className="font-label text-label-sm text-light-error">
                    {deleteError}
                  </p>
                )}
                <div className="flex items-center justify-end gap-gutter-xs">
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmOpen(false)}
                    className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-white font-label text-label-sm text-light-on-surface"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deletingStudent}
                    onClick={handleDeleteSelectedStudent}
                    className="px-gutter-md py-1 rounded bg-red-600 text-white font-label text-label-sm hover:bg-red-700 disabled:opacity-60"
                  >
                    {deletingStudent ? "Deleting..." : "Confirm delete"}
                  </button>
                </div>
              </div>
            )}

            {editToast && (
              <p role="status" className="font-label text-label-md text-success">
                {editToast}
              </p>
            )}

            {editOpen && (
              <form
                onSubmit={handleSaveStudentEdit}
                className="border border-light-primary rounded p-gutter-md bg-light-surface-container-low flex flex-col gap-gutter-sm"
              >
                <p className="font-headline text-label-lg text-light-on-surface">
                  Edit student details
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm">Student Name</span>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm">Mobile</span>
                    <input
                      type="tel"
                      required
                      value={editMobile}
                      onChange={(e) => setEditMobile(e.target.value)}
                      className="rounded border border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-sm"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm">Address</span>
                    <input
                      type="text"
                      value={editAddress}
                      onChange={(e) => setEditAddress(e.target.value)}
                      className="rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm">Email</span>
                    <input
                      type="email"
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      placeholder="student@email.com"
                      className="rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm">Status</span>
                    <select
                      value={editStatus}
                      onChange={(e) =>
                        setEditStatus(e.target.value as Student["status"])
                      }
                      className="rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                    >
                      <option value="Active">Active</option>
                      <option value="Completed">Completed</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </label>
                  <div className="flex flex-col gap-gutter-xs">
                    <CameraPhotoPicker
                      label="Student photo"
                      accept="image/*"
                      value={editPhoto}
                      onChange={(val) => {
                        setEditPhoto(val);
                        if (val) setRemoveCurrentPhoto(false);
                      }}
                      defaultFacing="user"
                      compact
                    />
                    {selectedStudent.photoUrl && !editPhoto && (
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-light-on-surface-variant cursor-pointer">
                        <input
                          type="checkbox"
                          checked={removeCurrentPhoto}
                          onChange={(e) => setRemoveCurrentPhoto(e.target.checked)}
                          className="rounded border-light-outline-variant text-light-error"
                        />
                        <span>Remove current photo</span>
                      </label>
                    )}
                  </div>
                </div>
                {editError && (
                  <p role="alert" className="font-label text-label-sm text-light-error">
                    {editError}
                  </p>
                )}
                <div className="flex items-center justify-end gap-gutter-xs">
                  <button
                    type="button"
                    onClick={() => setEditOpen(false)}
                    className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="px-gutter-md py-1 rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container disabled:opacity-60"
                  >
                    {savingEdit ? "Saving..." : "Save changes"}
                  </button>
                </div>
              </form>
            )}

            {selectedProgress && (
              <div className="grid grid-cols-3 gap-gutter-sm p-gutter-sm rounded bg-light-surface-container-low text-center">
                <div>
                  <p className="font-label text-label-sm text-light-on-surface-variant">Theory</p>
                  <p className="font-mono text-mono-md text-light-on-surface tabular-nums">
                    {selectedProgress.theoryCompleted}/{selectedProgress.theoryRequired}
                  </p>
                </div>
                <div>
                  <p className="font-label text-label-sm text-light-on-surface-variant">Simulator</p>
                  <p className="font-mono text-mono-md text-light-on-surface tabular-nums">
                    {selectedProgress.simulatorCompleted}/{selectedProgress.simulatorRequired}
                  </p>
                </div>
                <div>
                  <p className="font-label text-label-sm text-light-on-surface-variant">On-road</p>
                  <p className="font-mono text-mono-md text-light-on-surface tabular-nums">
                    {selectedProgress.onroadCompleted}/{selectedProgress.onroadRequired}
                  </p>
                </div>
              </div>
            )}

            {/* Record Fee Payment Form (hidden when fully paid) */}
            {selectedAdmission.balance > 0 ? (
              <form onSubmit={handleRecordPayment} className="flex flex-col gap-gutter-sm">
                <div className="grid grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-light-on-surface">Amount (₹)</span>
                    <input
                      id="pay-amount"
                      type="number"
                      min={1}
                      required
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-md text-light-on-surface tabular-nums"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-light-on-surface">Mode</span>
                    <select
                      value={payMode}
                      onChange={(e) => setPayMode(e.target.value as PaymentMode)}
                      className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md text-light-on-surface"
                    >
                      <option>UPI / GPay</option>
                      <option>Cash</option>
                      <option>Card</option>
                      <option>Bank Transfer</option>
                    </select>
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-gutter-sm">
                  <input
                    type="text"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="UPI / Ref no. (optional)"
                    className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-sm text-light-on-surface"
                  />
                  <input
                    type="text"
                    value={payRemarks}
                    onChange={(e) => setPayRemarks(e.target.value)}
                    placeholder="Remarks"
                    className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm text-light-on-surface"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingPayment}
                  className="w-full py-gutter-sm px-gutter-md rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container disabled:opacity-60 transition-colors duration-state-change"
                >
                  {savingPayment ? "Recording..." : "Record fee payment"}
                </button>
                {payError && <p className="font-label text-label-md text-light-error">{payError}</p>}
                {payToast && <p className="font-label text-label-md text-success">{payToast}</p>}
              </form>
            ) : (
              payToast && <p className="font-label text-label-md text-success">{payToast}</p>
            )}

            {/* Payment History & Receipts */}
            <div className="border-t border-light-outline-variant pt-gutter-sm flex flex-col gap-gutter-xs">
              <p className="font-label text-label-md text-light-on-surface-variant">
                Payment history ({studentPayments.length})
              </p>
              {studentPayments.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  No payments recorded yet.
                </p>
              ) : (
                studentPayments.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-gutter-sm p-gutter-xs rounded bg-light-surface-container-low"
                  >
                    <div>
                      <p className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                        {p.receiptNumber} · {formatINR(p.amount)} ({p.paymentMode})
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {formatDateDisplay(p.paymentDate)} · {p.recordedBy}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const { downloadFeeReceiptPdf } = await import("@/lib/pdf");
                        await downloadFeeReceiptPdf({
                          payment: p,
                          admission: selectedAdmission,
                          progress: selectedProgress,
                          bookings: studentBookings,
                          schoolSettings,
                        });
                      }}
                      className="inline-flex items-center gap-1 px-gutter-xs py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-primary hover:bg-light-surface-container"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">download</span>
                      <span>Receipt</span>
                    </button>
                  </div>
                ))
              )}

              {studentBookings.length > 0 && (
                <p className="font-body text-body-sm text-light-on-surface-variant mt-gutter-xs">
                  Booked sessions: {studentBookings.length} (Completed: {studentBookings.filter((b) => b.status === "Completed").length})
                </p>
              )}
            </div>
            </div>
          </section>
        </div>
      )}

      {previewPhotoUrl && (
        <div
          className="animate-backdrop-fade fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-gutter-md"
          onClick={() => setPreviewPhotoUrl(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop max-w-lg w-full bg-white rounded-md overflow-hidden shadow-2xl border border-light-outline-variant"
          >
            <div className="flex items-center justify-between px-gutter-md py-gutter-sm border-b border-light-outline-variant">
              <p className="font-headline text-label-lg text-light-on-surface">
                Student photo · {selectedStudent?.fullName}
              </p>
              <button
                type="button"
                aria-label="Close photo preview"
                onClick={() => setPreviewPhotoUrl(null)}
                className="text-light-on-surface-variant hover:text-light-on-surface"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <div className="p-gutter-md bg-slate-950 flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewPhotoUrl}
                alt={selectedStudent?.fullName || "Student photo"}
                className="max-h-[70vh] w-auto object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}
    </CrmShell>
  );
}
