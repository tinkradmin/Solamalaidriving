"use client";

import React, { useState } from "react";
import Link from "next/link";

export default function ResetPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to send reset request");
        return;
      }
      setMessage(data.message);
    } catch {
      setError("Network error while requesting password reset.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-gutter-lg bg-light-surface-container-low">
      <main className="w-full max-w-md flex flex-col gap-gutter-lg">
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
          <div className="h-1.5 bg-light-primary w-full" aria-hidden="true" />
          <div className="p-gutter-xl flex flex-col gap-gutter-md">
            <header className="flex flex-col gap-gutter-xs">
              <h1 className="font-headline text-headline-md text-light-on-surface">
                Reset staff password
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Enter your registered CRM email to receive a password reset link.
              </p>
            </header>

            <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">
                  Staff email address
                </span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="meenakshi@solamalaidrivingschool.in"
                  className="rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-sm font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-light-primary"
                />
              </label>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-gutter-sm px-gutter-md rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container disabled:opacity-60"
              >
                {loading ? "Sending..." : "Send reset link"}
              </button>

              {error && (
                <p role="alert" className="font-body text-body-sm text-light-error">
                  {error}
                </p>
              )}
              {message && (
                <p role="status" className="font-body text-body-sm text-success">
                  {message}
                </p>
              )}
            </form>

            <div className="pt-gutter-sm border-t border-light-outline-variant text-center">
              <Link href="/login" className="font-label text-label-md text-light-primary hover:underline">
                Back to sign in
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
