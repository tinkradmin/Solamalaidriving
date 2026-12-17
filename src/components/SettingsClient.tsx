"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CrmShell } from "@/components/CrmShell";
import { StatusBadge } from "@/components/StatusBadge";
import { SessionUser } from "@/lib/auth/session";
import {
  CoursePackage,
  SchoolSettings,
  UserAccount,
  UserRole,
} from "@/types/crm";
import { formatDateDisplay, formatINR, formatMobileDisplay } from "@/lib/format";

interface SettingsClientProps {
  user: SessionUser;
  today: string;
  initialSettings: SchoolSettings;
  initialCourses: CoursePackage[];
  initialUsers: UserAccount[];
}

export function SettingsClient({
  user,
  today,
  initialSettings,
  initialCourses,
  initialUsers,
}: SettingsClientProps) {
  const router = useRouter();
  const isAdmin = user.role === "admin";
  const [settings, setSettings] = useState<SchoolSettings>(initialSettings);
  const [courses, setCourses] = useState<CoursePackage[]>(initialCourses);
  const [users, setUsers] = useState<UserAccount[]>(initialUsers);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Add user account
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserMobile, setNewUserMobile] = useState("");
  const [newUserRole, setNewUserRole] = useState<UserRole>("manager");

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
      router.refresh();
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
    await savePatch(
      {
        userAccount: {
          fullName: newUserName,
          email: newUserEmail,
          mobile: newUserMobile,
          role: newUserRole,
        },
      },
      `Account created for ${newUserName}.`
    );
    setNewUserName("");
    setNewUserEmail("");
    setNewUserMobile("");
  }

  return (
    <CrmShell
      title={isAdmin ? "Course settings" : "Staff CRM accounts"}
      subtitle={`${formatDateDisplay(today)} · ${
        isAdmin ? "19-session course rules & fee packages" : "User accounts & access control"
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

      {/* CRM User Accounts (Manager only) */}
      {!isAdmin && (
        <div className="flex flex-col gap-gutter-lg">
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant">
              <h2 className="font-headline text-headline-sm text-light-on-surface">CRM user accounts</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Admin holds full permissions; Manager holds operational permissions enforced at API and database layers.
              </p>
            </header>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-gutter-lg py-gutter-sm font-label text-label-md text-light-on-surface-variant">Staff member</th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">Email &amp; mobile</th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">Role</th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right">Status</th>
                    <th className="px-gutter-lg py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-light-surface-container-low">
                      <td className="px-gutter-lg py-gutter-md font-label text-label-lg text-light-on-surface">{u.fullName}</td>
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
                          <option value="admin">Admin</option>
                          <option value="manager">Manager</option>
                        </select>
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
                        <button
                          type="button"
                          disabled={u.id === user.id}
                          onClick={() =>
                            savePatch(
                              { deleteUserAccountId: u.id },
                              `Removed CRM account ${u.fullName}.`
                            )
                          }
                          className="px-gutter-sm py-1 rounded border border-red-300 bg-red-50 text-red-800 font-label text-label-sm hover:bg-red-100 disabled:opacity-40"
                        >
                          {u.id === user.id ? "Current" : "Remove"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <h3 className="font-headline text-headline-sm text-light-on-surface">Create staff CRM account</h3>
            <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-5 gap-gutter-md items-end">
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
                  <option value="manager">Manager</option>
                  <option value="admin">Admin</option>
                </select>
              </label>
              <button
                type="submit"
                className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container"
              >
                Add account
              </button>
            </form>
          </section>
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
