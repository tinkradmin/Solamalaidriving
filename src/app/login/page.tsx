"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserRole } from "@/types/crm";

const ROLE_DEFAULTS: Record<UserRole, string> = {
  admin: "meenakshi@solamalaidrivingschool.in",
  manager: "ramesh@solamalaidrivingschool.in",
};

export default function LoginPage() {
  const router = useRouter();
  const [selectedRole, setSelectedRole] = useState<UserRole>("admin");
  const [email, setEmail] = useState(ROLE_DEFAULTS.admin);
  const [password, setPassword] = useState("solamalai123");
  const [showPassword, setShowPassword] = useState(false);
  const [supabaseConfigured, setSupabaseConfigured] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((d) => setSupabaseConfigured(Boolean(d.supabaseConfigured)))
      .catch(() => setSupabaseConfigured(false));
  }, []);

  function switchRole(role: UserRole) {
    setSelectedRole(role);
    setEmail(ROLE_DEFAULTS[role]);
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed");
        return;
      }
      setSuccessMsg("Signed in! Redirecting to dashboard...");
      router.push(data.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      setError("Network error while signing in.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-gutter-lg bg-gradient-to-br from-[#EAF0FA] via-[#F6F7FB] to-[#E3EBF8]">
      <main className="w-full max-w-md flex flex-col gap-gutter-lg">
        {/* Brand Logo */}
        <div className="flex flex-col items-center gap-gutter-xs text-center">
          <Link
            href="/"
            className="rounded-md bg-white border border-light-outline-variant px-5 py-3 shadow-sm hover:border-light-primary transition-colors"
          >
            <Image
              src="/logo-sidebar.png"
              alt="Solamalai Driving School logo"
              width={1104}
              height={288}
              priority
              className="h-11 w-auto object-contain"
            />
          </Link>
          <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
            CRM &amp; Operations Portal
          </p>
        </div>

        {/* Centered Auth Card with Royal Navy + Crimson Accent */}
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-lg overflow-hidden">
          <div className="h-1.5 bg-gradient-to-r from-[#0B2E59] via-[#164682] to-[#B91C2B] w-full" aria-hidden="true" />
          <div className="p-gutter-xl flex flex-col gap-gutter-md">
            <header className="flex flex-col gap-gutter-xs">
              <h1 className="font-headline text-headline-md text-light-on-surface">
                Sign in to your account
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Choose your role to continue.
              </p>
            </header>

            {/* Role Toggle */}
            <div
              className="grid grid-cols-2 gap-gutter-xs rounded border border-light-outline-variant p-gutter-xs bg-light-surface-container-low"
              role="tablist"
              aria-label="Select account role"
            >
              {(["admin", "manager"] as const).map((role) => {
                const active = selectedRole === role;
                return (
                  <button
                    key={role}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => switchRole(role)}
                    className={`py-gutter-xs rounded font-label text-label-md capitalize transition-colors duration-state-change ${
                      active
                        ? "bg-light-primary text-light-on-primary"
                        : "text-light-on-surface-variant hover:bg-light-surface-container"
                    }`}
                  >
                    {role}
                  </button>
                );
              })}
            </div>

            {supabaseConfigured === false && (
              <div className="p-gutter-sm rounded bg-warning-container/60 border border-warning-container text-on-warning-container font-body text-body-sm">
                <strong>Local Preview Mode:</strong> Supabase env vars are not set yet. Use the prefilled {selectedRole} email with any 4+ character password to test full RBAC workflows.
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">
                  Email address
                </span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={ROLE_DEFAULTS[selectedRole]}
                  className="rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-sm font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-light-primary"
                />
              </label>

              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <label
                    htmlFor="staff-password"
                    className="font-label text-label-md text-light-on-surface"
                  >
                    Password
                  </label>
                  <Link
                    href="/reset-password"
                    className="font-label text-label-sm text-light-primary hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative flex items-center">
                  <input
                    id="staff-password"
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low pl-gutter-sm pr-10 py-gutter-sm font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-light-primary"
                  />
                  <button
                    type="button"
                    aria-label="Toggle password visibility"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2 inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:text-light-on-surface"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {showPassword ? "visibility_off" : "visibility"}
                    </span>
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-gutter-sm px-gutter-md rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change disabled:opacity-60"
              >
                {loading ? "Signing in..." : "Sign in"}
              </button>

              {error && (
                <p role="alert" className="font-label text-label-md text-light-error text-center">
                  {error}
                </p>
              )}
              {successMsg && (
                <p role="status" className="font-label text-label-md text-success text-center">
                  {successMsg}
                </p>
              )}
            </form>

            <footer className="pt-gutter-sm border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-xs text-light-on-surface-variant">
              <div className="flex items-center gap-gutter-xs">
                <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
                  verified_user
                </span>
                <p className="font-body text-body-sm">
                  Role permissions &amp; login activity are audited on every session.
                </p>
              </div>
              <Link
                href="/"
                className="font-label text-label-sm text-light-primary hover:underline"
              >
                ← Back to home
              </Link>
            </footer>
          </div>
        </section>
      </main>
    </div>
  );
}
