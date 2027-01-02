"use client";

import React, { useState } from "react";
import { CrmShell } from "@/components/CrmShell";
import { CameraPhotoPicker, UploadedFileState } from "@/components/CameraPhotoPicker";
import { StatusBadge } from "@/components/StatusBadge";
import { SessionUser } from "@/lib/auth/session";
import {
  CoursePackage,
  SchoolSettings,
  UserAccount,
  UserRole,
} from "@/types/crm";
import { formatDateDisplay, formatINR, formatMobileDisplay, getInitials } from "@/lib/format";

interface SettingsClientProps {
  user: SessionUser;
  today: string;
  initialSettings: SchoolSettings;
  initialCourses: CoursePackage[];
  initialUsers: UserAccount[];
  remoteStorageMissing?: boolean;
}

const USERS_PAGE_SIZE = 5;

export function SettingsClient({
  user,
  today,
  initialSettings,
  initialCourses,
  initialUsers,
  remoteStorageMissing = false,
}: SettingsClientProps) {
  const isAdmin = user.role === "admin" || user.role === "owner";
  const canManageAccounts = user.role === "manager" || user.role === "owner";
  const [settings, setSettings] = useState<SchoolSettings>(initialSettings);
  const [courses, setCourses] = useState<CoursePackage[]>(initialCourses);
  const [users, setUsers] = useState<UserAccount[]>(initialUsers);
  const [usersPage, setUsersPage] = useState(1);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Add user account
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserMobile, setNewUserMobile] = useState("");
  const [newUserRole, setNewUserRole] = useState<UserRole>("manager");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [showNewUserPassword, setShowNewUserPassword] = useState(false);
  const [newUserPhoto, setNewUserPhoto] = useState<UploadedFileState | null>(null);

  // Edit user account modal
  const [editTargetUser, setEditTargetUser] = useState<UserAccount | null>(null);
  const [editUserName, setEditUserName] = useState("");
  const [editUserEmail, setEditUserEmail] = useState("");
  const [editUserMobile, setEditUserMobile] = useState("");
  const [editUserRole, setEditUserRole] = useState<UserRole>("manager");
  const [editUserStatus, setEditUserStatus] = useState<"active" | "inactive">("active");
  const [editUserPhoto, setEditUserPhoto] = useState<UploadedFileState | null>(null);
  const [removeExistingUserPhoto, setRemoveExistingUserPhoto] = useState(false);
  const [savingEditUser, setSavingEditUser] = useState(false);
  const [previewUserPhoto, setPreviewUserPhoto] = useState<{ url: string; name: string } | null>(
    null
  );

  // Reset password for existing user
  const [resetTargetUser, setResetTargetUser] = useState<UserAccount | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetConfirmPassword, setResetConfirmPassword] = useState("");
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [savingReset, setSavingReset] = useState(false);

  // Edit fee package
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [editCourseName, setEditCourseName] = useState("");
  const [editCourseFee, setEditCourseFee] = useState("");
  const [editCourseDuration, setEditCourseDuration] = useState("");
  const [savingCourseId, setSavingCourseId] = useState<string | null>(null);

  async function savePatch(payload: Record<string, unknown>, message: string): Promise<boolean> {
    setToast(null);
    setErrorMsg(null);
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok) {
      setSettings(data.schoolSettings);
      setCourses(data.courses);
      setUsers(data.users);
      setToast(message);
      return true;
    } else {
      setErrorMsg(data.error || "Unable to save changes.");
      return false;
    }
  }

  function startEditCourse(c: CoursePackage) {
    setEditingCourseId(c.id);
    setEditCourseName(c.name);
    setEditCourseFee(String(c.feeAmount));
    setEditCourseDuration(String(c.sessionDurationMins));
    setToast(null);
    setErrorMsg(null);
  }

  async function handleSaveCourse(e: React.FormEvent, courseId: string) {
    e.preventDefault();
    const trimmedName = editCourseName.trim();
    const parsedFee = Number(editCourseFee);
    const parsedDuration = Number(editCourseDuration);
    if (!trimmedName) {
      setErrorMsg("Course name cannot be empty.");
      return;
    }
    if (!Number.isFinite(parsedFee) || parsedFee < 0) {
      setErrorMsg("Fee package price must be 0 or greater.");
      return;
    }
    if (!Number.isFinite(parsedDuration) || parsedDuration < 1) {
      setErrorMsg("Timing must be at least 1 minute.");
      return;
    }
    setSavingCourseId(courseId);
    try {
      const ok = await savePatch(
        {
          coursePackage: {
            id: courseId,
            name: trimmedName,
            feeAmount: Math.round(parsedFee),
            sessionDurationMins: Math.round(parsedDuration),
          },
        },
        `Updated ${trimmedName} fee package.`
      );
      if (ok) {
        setEditingCourseId(null);
      }
    } finally {
      setSavingCourseId(null);
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    if (newUserPassword.length < 4) {
      setErrorMsg("Password must be at least 4 characters.");
      return;
    }
    const ok = await savePatch(
      {
        userAccount: {
          fullName: newUserName,
          email: newUserEmail,
          mobile: newUserMobile,
          role: newUserRole,
          password: newUserPassword,
          photo: newUserPhoto ?? undefined,
        },
      },
      `Account created for ${newUserName}.`
    );
    if (ok) {
      setNewUserName("");
      setNewUserEmail("");
      setNewUserMobile("");
      setNewUserPassword("");
      setShowNewUserPassword(false);
      setNewUserPhoto(null);
      setUsersPage(Math.max(1, Math.ceil((users.length + 1) / USERS_PAGE_SIZE)));
    }
  }

  function openEditUserModal(u: UserAccount) {
    setEditTargetUser(u);
    setEditUserName(u.fullName);
    setEditUserEmail(u.email);
    setEditUserMobile(u.mobile || "");
    setEditUserRole(u.role);
    setEditUserStatus(u.status);
    setEditUserPhoto(null);
    setRemoveExistingUserPhoto(false);
    setToast(null);
    setErrorMsg(null);
  }

  async function handleSaveEditUser(e: React.FormEvent) {
    e.preventDefault();
    if (!editTargetUser) return;
    const trimmedName = editUserName.trim();
    const trimmedEmail = editUserEmail.trim().toLowerCase();
    if (trimmedName.length < 2) {
      setErrorMsg("Full name must be at least 2 characters.");
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setErrorMsg("Enter a valid email address.");
      return;
    }
    setSavingEditUser(true);
    try {
      const ok = await savePatch(
        {
          userAccount: {
            id: editTargetUser.id,
            fullName: trimmedName,
            email: trimmedEmail,
            mobile: editUserMobile.trim(),
            role: editUserRole,
            status: editUserStatus,
            photo: editUserPhoto ?? undefined,
            removePhoto: removeExistingUserPhoto || undefined,
          },
        },
        `Updated CRM account for ${trimmedName}.`
      );
      if (ok) {
        setEditTargetUser(null);
        setEditUserPhoto(null);
        setRemoveExistingUserPhoto(false);
      }
    } finally {
      setSavingEditUser(false);
    }
  }

  function openResetPasswordModal(u: UserAccount) {
    setResetTargetUser(u);
    setResetPassword("");
    setResetConfirmPassword("");
    setShowResetPassword(false);
    setToast(null);
    setErrorMsg(null);
  }

  async function handleResetUserPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTargetUser) return;
    if (resetPassword.length < 4) {
      setErrorMsg("New password must be at least 4 characters.");
      return;
    }
    if (resetPassword !== resetConfirmPassword) {
      setErrorMsg("New password and confirm password do not match.");
      return;
    }
    setSavingReset(true);
    try {
      const ok = await savePatch(
        {
          resetUserPassword: {
            id: resetTargetUser.id,
            password: resetPassword,
          },
        },
        `Password updated for ${resetTargetUser.fullName} (${resetTargetUser.email}).`
      );
      if (ok) {
        setResetTargetUser(null);
        setResetPassword("");
        setResetConfirmPassword("");
      }
    } finally {
      setSavingReset(false);
    }
  }

  const totalUserPages = Math.max(1, Math.ceil(users.length / USERS_PAGE_SIZE));
  const safeUsersPage = Math.min(usersPage, totalUserPages);
  const startUserIdx = (safeUsersPage - 1) * USERS_PAGE_SIZE;
  const paginatedUsers = users.slice(startUserIdx, startUserIdx + USERS_PAGE_SIZE);

  return (
    <CrmShell
      title={
        isAdmin && canManageAccounts
          ? "Course settings & CRM accounts"
          : isAdmin
            ? "Course settings"
            : "Staff CRM accounts"
      }
      subtitle={`${formatDateDisplay(today)} · ${
        isAdmin && canManageAccounts
          ? "19-session rules, fee packages & user accounts"
          : isAdmin
            ? "19-session course rules & fee packages"
            : "User accounts & access control"
      }`}
      user={user}
    >

      {errorMsg && (
        <div role="alert" className="p-gutter-sm rounded bg-light-error-container text-light-on-error-container font-label text-label-md">
          {errorMsg}
        </div>
      )}

      {toast && (
        <div role="status" className="p-gutter-sm rounded bg-success-container text-on-success-container font-label text-label-md">
          {toast}
        </div>
      )}

      {/* CRM User Accounts (Manager & Owner) */}
      {canManageAccounts && (
        <div className="flex flex-col gap-gutter-lg">
          {remoteStorageMissing && (
            <div role="status" className="p-gutter-sm rounded border border-amber-300 bg-warning-container/70 text-on-warning-container font-body text-body-sm">
              <strong>Vercel Persistence Notice:</strong>{" "}
              <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> is not set in Vercel Environment Variables yet. Newly created logins and password resets are saved only in temporary per-instance memory until{" "}
              <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> is added and redeployed.
            </div>
          )}
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-headline-sm text-light-on-surface">CRM user accounts</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Admin holds full permissions; Manager holds operational permissions enforced at API and database layers.
                </p>
              </div>
              <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                {users.length} total {users.length === 1 ? "account" : "accounts"}
              </span>
            </header>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-gutter-lg py-gutter-sm font-label text-label-md text-light-on-surface-variant">Staff member</th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">Email &amp; mobile</th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">Role</th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">Password</th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right">Status</th>
                    <th className="px-gutter-lg py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {paginatedUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-light-surface-container-low">
                      <td className="px-gutter-lg py-gutter-md font-label text-label-lg text-light-on-surface">
                        <div className="flex items-center gap-gutter-sm">
                          {u.photoUrl ? (
                            <button
                              type="button"
                              onClick={() => setPreviewUserPhoto({ url: u.photoUrl!, name: u.fullName })}
                              title={`View ${u.fullName}'s photo`}
                              className="w-9 h-9 rounded-full overflow-hidden border border-light-outline-variant bg-light-surface-container-low shrink-0 hover:ring-2 hover:ring-light-primary transition-all"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={u.photoUrl}
                                alt={u.fullName}
                                className="w-full h-full object-cover"
                              />
                            </button>
                          ) : (
                            <span className="w-9 h-9 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-sm flex items-center justify-center shrink-0">
                              {getInitials(u.fullName)}
                            </span>
                          )}
                          <span>{u.fullName}</span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <p className="font-body text-body-sm text-light-on-surface">{u.email}</p>
                        <p className="font-mono text-mono-sm text-light-on-surface-variant">{formatMobileDisplay(u.mobile)}</p>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <select
                          aria-label={`Role for ${u.fullName}`}
                          value={u.role}
                          onChange={(e) =>
                            savePatch(
                              { userAccount: { id: u.id, role: e.target.value as UserRole } },
                              `Updated ${u.fullName}'s role.`
                            )
                          }
                          className="rounded border border-light-outline-variant bg-light-surface-container-low font-label text-label-sm py-1 capitalize"
                        >
                          <option value="owner">Owner</option>
                          <option value="admin">Admin</option>
                          <option value="manager">Manager</option>
                        </select>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <StatusBadge
                          label={u.hasPassword ? "Password set" : "Not set"}
                          tone={u.hasPassword ? "success" : "neutral"}
                        />
                      </td>
                      <td className="px-gutter-md py-gutter-md text-right">
                        <button
                          type="button"
                          onClick={() =>
                            savePatch(
                              {
                                userAccount: {
                                  id: u.id,
                                  status: u.status === "active" ? "inactive" : "active",
                                },
                              },
                              `Updated ${u.fullName}'s account status.`
                            )
                          }
                        >
                          <StatusBadge
                            label={u.status === "active" ? "Active" : "Inactive"}
                            tone={u.status === "active" ? "success" : "error"}
                          />
                        </button>
                      </td>
                      <td className="px-gutter-lg py-gutter-md text-right">
                        <div className="inline-flex items-center justify-end gap-gutter-xs">
                          <button
                            type="button"
                            onClick={() => openEditUserModal(u)}
                            className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-label text-label-sm hover:bg-light-surface-container whitespace-nowrap"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => openResetPasswordModal(u)}
                            className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low text-light-primary font-label text-label-sm hover:bg-light-secondary-container/40 whitespace-nowrap"
                          >
                            Reset password
                          </button>
                          <button
                            type="button"
                            disabled={u.id === user.id}
                            onClick={() =>
                              savePatch(
                                { deleteUserAccountId: u.id },
                                `Removed CRM account ${u.fullName}.`
                              )
                            }
                            className="px-gutter-sm py-1 rounded border border-red-300 bg-red-50 text-red-800 font-label text-label-sm hover:bg-red-100 disabled:opacity-40 whitespace-nowrap"
                          >
                            {u.id === user.id ? "Current" : "Remove"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <footer className="px-gutter-lg py-gutter-sm border-t border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-gutter-sm">
              <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                {users.length === 0
                  ? "No accounts found"
                  : `Showing ${startUserIdx + 1}–${Math.min(
                      startUserIdx + USERS_PAGE_SIZE,
                      users.length
                    )} of ${users.length} accounts`}
              </p>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safeUsersPage <= 1}
                  onClick={() => setUsersPage((p) => Math.max(1, p - 1))}
                  className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface hover:bg-light-surface-container disabled:opacity-40"
                >
                  Previous
                </button>
                {Array.from({ length: totalUserPages }, (_, idx) => idx + 1).map((pageNum) => (
                  <button
                    key={pageNum}
                    type="button"
                    aria-current={pageNum === safeUsersPage ? "page" : undefined}
                    onClick={() => setUsersPage(pageNum)}
                    className={`min-w-[30px] px-2 py-1 rounded border font-label text-label-sm tabular-nums ${
                      pageNum === safeUsersPage
                        ? "border-light-primary bg-light-primary text-light-on-primary"
                        : "border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container"
                    }`}
                  >
                    {pageNum}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={safeUsersPage >= totalUserPages}
                  onClick={() => setUsersPage((p) => Math.min(totalUserPages, p + 1))}
                  className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface hover:bg-light-surface-container disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </footer>
          </section>

          {resetTargetUser && (
            <section className="bg-light-surface-container-lowest border border-light-primary rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <h3 className="font-headline text-headline-sm text-light-on-surface">
                    Reset password for {resetTargetUser.fullName}
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {resetTargetUser.email} · {resetTargetUser.role}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setResetTargetUser(null)}
                  className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low font-label text-label-sm text-light-on-surface hover:bg-light-surface-container"
                >
                  Cancel
                </button>
              </div>
              <form
                onSubmit={handleResetUserPassword}
                className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md items-end"
              >
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm">New password</span>
                  <div className="relative flex items-center">
                    <input
                      type={showResetPassword ? "text" : "password"}
                      required
                      minLength={4}
                      value={resetPassword}
                      onChange={(e) => setResetPassword(e.target.value)}
                      placeholder="Min 4 characters"
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-low pr-9 font-body text-body-sm"
                    />
                    <button
                      type="button"
                      aria-label="Toggle reset password visibility"
                      onClick={() => setShowResetPassword((prev) => !prev)}
                      className="absolute right-2 text-light-on-surface-variant hover:text-light-on-surface"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        {showResetPassword ? "visibility_off" : "visibility"}
                      </span>
                    </button>
                  </div>
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm">Confirm password</span>
                  <input
                    type={showResetPassword ? "text" : "password"}
                    required
                    minLength={4}
                    value={resetConfirmPassword}
                    onChange={(e) => setResetConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                  />
                </label>
                <button
                  type="submit"
                  disabled={savingReset}
                  className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container disabled:opacity-50"
                >
                  {savingReset ? "Updating..." : "Update password"}
                </button>
              </form>
            </section>
          )}

          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <h3 className="font-headline text-headline-sm text-light-on-surface">Create staff CRM account</h3>
            <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-gutter-md items-end">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm">Full name</span>
                <input
                  type="text"
                  required
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm">Email</span>
                <input
                  type="email"
                  required
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm">Mobile</span>
                <input
                  type="tel"
                  value={newUserMobile}
                  onChange={(e) => setNewUserMobile(e.target.value)}
                  className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-sm"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm">Role</span>
                <select
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                  className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                >
                  <option value="owner">Owner</option>
                  <option value="manager">Manager</option>
                  <option value="admin">Admin</option>
                </select>
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm">Password</span>
                <div className="relative flex items-center">
                  <input
                    type={showNewUserPassword ? "text" : "password"}
                    required
                    minLength={4}
                    value={newUserPassword}
                    onChange={(e) => setNewUserPassword(e.target.value)}
                    placeholder="Min 4 chars"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low pr-9 font-body text-body-sm"
                  />
                  <button
                    type="button"
                    aria-label="Toggle new account password visibility"
                    onClick={() => setShowNewUserPassword((prev) => !prev)}
                    className="absolute right-2 text-light-on-surface-variant hover:text-light-on-surface"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      {showNewUserPassword ? "visibility_off" : "visibility"}
                    </span>
                  </button>
                </div>
              </label>
              <div className="sm:col-span-2 lg:col-span-5 pt-gutter-sm border-t border-light-outline-variant flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
                <div className="flex-1 max-w-md">
                  <CameraPhotoPicker
                    label="Account photo (optional)"
                    accept="image/*"
                    value={newUserPhoto}
                    onChange={setNewUserPhoto}
                    defaultFacing="user"
                    compact
                  />
                </div>
                <button
                  type="submit"
                  className="px-gutter-lg py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container shrink-0"
                >
                  Add account
                </button>
              </div>
            </form>
          </section>

          {/* Edit CRM User Account Popup Modal */}
          {editTargetUser && (
            <div
              className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-gutter-md"
              onClick={() => !savingEditUser && setEditTargetUser(null)}
            >
              <div
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl shadow-2xl w-full max-w-lg overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="bg-light-primary text-light-on-primary px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-sm">
                  <div className="flex items-center gap-gutter-sm min-w-0">
                    {editTargetUser.photoUrl && !removeExistingUserPhoto && !editUserPhoto ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={editTargetUser.photoUrl}
                        alt={editTargetUser.fullName}
                        className="w-10 h-10 rounded-full object-cover border border-white/30 shrink-0"
                      />
                    ) : (
                      <span className="w-10 h-10 rounded-full bg-white/20 text-white font-label text-label-md flex items-center justify-center shrink-0">
                        {getInitials(editUserName || editTargetUser.fullName)}
                      </span>
                    )}
                    <div className="min-w-0">
                      <h3 className="font-headline text-headline-sm truncate">
                        Edit CRM User Account
                      </h3>
                      <p className="font-body text-body-sm text-white/80 truncate">
                        {editTargetUser.email}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Close edit account popup"
                    disabled={savingEditUser}
                    onClick={() => setEditTargetUser(null)}
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                </div>

                <form onSubmit={handleSaveEditUser} className="p-gutter-lg flex flex-col gap-gutter-md max-h-[82vh] overflow-y-auto">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-sm">Full name</span>
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={editUserName}
                        onChange={(e) => setEditUserName(e.target.value)}
                        className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                      />
                    </label>
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-sm">Mobile</span>
                      <input
                        type="tel"
                        value={editUserMobile}
                        onChange={(e) => setEditUserMobile(e.target.value)}
                        className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-sm"
                      />
                    </label>
                  </div>

                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm">Email</span>
                    <input
                      type="email"
                      required
                      value={editUserEmail}
                      onChange={(e) => setEditUserEmail(e.target.value)}
                      className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                    />
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-sm">Role</span>
                      <select
                        value={editUserRole}
                        onChange={(e) => setEditUserRole(e.target.value as UserRole)}
                        className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                      >
                        <option value="owner">Owner</option>
                        <option value="manager">Manager</option>
                        <option value="admin">Admin</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-sm">Status</span>
                      <select
                        value={editUserStatus}
                        onChange={(e) => setEditUserStatus(e.target.value as "active" | "inactive")}
                        className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                      >
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                      </select>
                    </label>
                  </div>

                  {editTargetUser.photoUrl && (
                    <div className="p-gutter-sm rounded-lg border border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-gutter-sm">
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        {!removeExistingUserPhoto ? (
                          <>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={editTargetUser.photoUrl}
                              alt={editTargetUser.fullName}
                              className="w-11 h-11 rounded-full object-cover border border-light-outline-variant shrink-0"
                            />
                            <span className="font-body text-body-sm text-light-on-surface truncate">
                              Current profile photo
                            </span>
                          </>
                        ) : (
                          <span className="font-body text-body-sm text-red-700">
                            Current photo will be removed on save
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setRemoveExistingUserPhoto((prev) => !prev)}
                        className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface hover:bg-light-surface-container shrink-0"
                      >
                        {removeExistingUserPhoto ? "Keep photo" : "Remove photo"}
                      </button>
                    </div>
                  )}

                  <CameraPhotoPicker
                    label={editTargetUser.photoUrl ? "Replace photo (Upload or Take Photo)" : "Account photo (Upload or Take Photo)"}
                    accept="image/*"
                    value={editUserPhoto}
                    onChange={(file) => {
                      setEditUserPhoto(file);
                      if (file) setRemoveExistingUserPhoto(false);
                    }}
                    defaultFacing="user"
                  />

                  <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                    <button
                      type="button"
                      disabled={savingEditUser}
                      onClick={() => setEditTargetUser(null)}
                      className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low font-label text-label-md text-light-on-surface hover:bg-light-surface-container"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingEditUser}
                      className="px-gutter-lg py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container disabled:opacity-50"
                    >
                      {savingEditUser ? "Saving..." : "Save changes"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Account Photo Preview Modal */}
          {previewUserPhoto && (
            <div
              className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-gutter-md"
              onClick={() => setPreviewUserPhoto(null)}
            >
              <div
                className="bg-light-surface-container-lowest rounded-xl shadow-2xl border border-light-outline-variant max-w-md w-full overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-gutter-lg py-gutter-sm border-b border-light-outline-variant flex items-center justify-between">
                  <h3 className="font-headline text-headline-sm text-light-on-surface truncate">
                    {previewUserPhoto.name}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setPreviewUserPhoto(null)}
                    className="w-8 h-8 rounded-full hover:bg-light-surface-container flex items-center justify-center text-light-on-surface"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                </div>
                <div className="p-gutter-md bg-light-surface-container-low flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUserPhoto.url}
                    alt={previewUserPhoto.name}
                    className="max-h-[65vh] w-auto rounded-lg object-contain"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Course 3/6/10 Rules (Admin) */}
      {isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
            <h2 className="font-headline text-headline-sm text-light-on-surface">19-session course structure</h2>
            <div className="grid grid-cols-3 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Theory</span>
                <input
                  type="number"
                  min={0}
                  value={settings.defaultTheoryCount}
                  onChange={(e) =>
                    setSettings({ ...settings, defaultTheoryCount: Number(e.target.value) })
                  }
                  className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-md tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Simulator</span>
                <input
                  type="number"
                  min={0}
                  value={settings.defaultSimulatorCount}
                  onChange={(e) =>
                    setSettings({ ...settings, defaultSimulatorCount: Number(e.target.value) })
                  }
                  className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-md tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">On-road</span>
                <input
                  type="number"
                  min={0}
                  value={settings.defaultOnroadCount}
                  onChange={(e) =>
                    setSettings({ ...settings, defaultOnroadCount: Number(e.target.value) })
                  }
                  className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-md tabular-nums"
                />
              </label>
            </div>
            <label className="flex items-center justify-between pt-gutter-xs">
              <span className="font-label text-label-md">Allow variable course packages</span>
              <input
                type="checkbox"
                checked={settings.allowVariablePackages}
                onChange={(e) =>
                  setSettings({ ...settings, allowVariablePackages: e.target.checked })
                }
                className="w-4 h-4 rounded-sm border-light-outline text-light-primary"
              />
            </label>
            <button
              type="button"
              onClick={() => savePatch({ schoolSettings: settings }, "Saved course structure defaults.")}
              className="self-start px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container"
            >
              Save structure
            </button>
          </section>

          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">Default fee packages</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Edit course name, fee price, and session timing shown across enquiries &amp; admissions.
              </p>
            </div>
            <div className="flex flex-col gap-gutter-sm">
              {courses.map((c) =>
                editingCourseId === c.id ? (
                  <form
                    key={c.id}
                    onSubmit={(e) => handleSaveCourse(e, c.id)}
                    className="flex flex-col gap-gutter-sm p-gutter-sm rounded border border-light-primary bg-light-surface-container-low"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-light-on-surface-variant">Course name</span>
                        <input
                          type="text"
                          required
                          value={editCourseName}
                          onChange={(e) => setEditCourseName(e.target.value)}
                          className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 font-body text-body-sm text-light-on-surface"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-light-on-surface-variant">Price (₹)</span>
                        <input
                          type="number"
                          min={0}
                          required
                          value={editCourseFee}
                          onChange={(e) => setEditCourseFee(e.target.value)}
                          className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 font-mono text-mono-sm tabular-nums text-light-on-surface"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-light-on-surface-variant">Timing (mins)</span>
                        <input
                          type="number"
                          min={1}
                          required
                          value={editCourseDuration}
                          onChange={(e) => setEditCourseDuration(e.target.value)}
                          className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 font-mono text-mono-sm tabular-nums text-light-on-surface"
                        />
                      </label>
                    </div>
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                        {c.theorySessions}T · {c.simulatorSessions}S · {c.onroadSessions}R
                      </span>
                      <div className="flex items-center gap-gutter-xs">
                        <button
                          type="button"
                          onClick={() => setEditingCourseId(null)}
                          disabled={savingCourseId === c.id}
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface hover:bg-light-surface-container"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingCourseId === c.id}
                          className="px-gutter-sm py-1 rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container disabled:opacity-50"
                        >
                          {savingCourseId === c.id ? "Saving..." : "Save"}
                        </button>
                      </div>
                    </div>
                  </form>
                ) : (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-gutter-sm p-gutter-sm rounded bg-light-surface-container-low"
                  >
                    <div>
                      <p className="font-label text-label-lg text-light-on-surface">{c.name}</p>
                      <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                        {c.theorySessions}T · {c.simulatorSessions}S · {c.onroadSessions}R ({c.sessionDurationMins} mins)
                      </p>
                    </div>
                    <div className="flex items-center gap-gutter-sm">
                      <span className="font-mono text-mono-md tabular-nums text-light-on-surface">
                        {formatINR(c.feeAmount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => startEditCourse(c)}
                        aria-label={`Edit ${c.name}`}
                        className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface hover:bg-light-surface-container"
                      >
                        Edit
                      </button>
                    </div>
                  </div>
                )
              )}
            </div>
          </section>
        </div>
      )}
    </CrmShell>
  );
}
