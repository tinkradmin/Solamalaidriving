"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { CoursePackage, SchoolSettings } from "@/types/crm";
import { formatINR } from "@/lib/format";

interface LandingClientProps {
  schoolSettings: SchoolSettings;
  courses: CoursePackage[];
}

const TRAINING_STAGES = [
  {
    step: "01",
    title: "Classroom Theory",
    sessions: "3 Sessions",
    icon: "menu_book",
    description:
      "Master traffic signs, defensive driving principles, road rules, and RTO LLR test preparation.",
    accent: "bg-light-secondary-container text-light-primary",
  },
  {
    step: "02",
    title: "Driving Simulator",
    sessions: "6 Sessions",
    icon: "sports_esports",
    description:
      "Build clutch, brake, gear, and steering muscle memory safely indoors before entering city traffic.",
    accent: "bg-warning-container text-on-warning-container",
  },
  {
    step: "03",
    title: "On-Road Practical",
    sessions: "10 Sessions",
    icon: "directions_car",
    description:
      "Guided one-on-one road training in dual-control cars covering city traffic, slopes, parking, and RTO track tests.",
    accent: "bg-success-container text-on-success-container",
  },
];

export function LandingClient({ schoolSettings, courses }: LandingClientProps) {
  const [prospectName, setProspectName] = useState("");
  const [mobile, setMobile] = useState("");
  const [courseInterest, setCourseInterest] = useState(
    courses[0]?.name || "Basic"
  );
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitMsg, setSubmitMsg] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  function selectPackageForEnquiry(courseName: string) {
    setCourseInterest(courseName);
    const el = document.getElementById("enquiry");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  }

  async function handleEnquirySubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitMsg(null);
    setSubmitError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/public/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prospectName,
          mobile,
          courseInterest,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || "Unable to submit enquiry right now.");
        return;
      }
      setSubmitMsg(
        data.message ||
          "Thank you! Our admissions team will contact you shortly."
      );
      setProspectName("");
      setMobile("");
      setNotes("");
    } catch {
      setSubmitError("Network error while sending enquiry. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-light-outline-variant">
        <div className="max-w-7xl mx-auto px-gutter-md sm:px-gutter-lg h-16 flex items-center justify-between gap-gutter-md">
          <Link href="/" className="flex items-center gap-gutter-sm shrink-0">
            <Image
              src="/logo-sidebar.png"
              alt="Solamalai Driving School logo"
              width={1104}
              height={288}
              priority
              className="h-9 w-auto object-contain"
            />
          </Link>

          <nav
            aria-label="Landing navigation"
            className="hidden md:flex items-center gap-gutter-lg font-label text-label-lg text-light-on-surface-variant"
          >
            <a href="#programs" className="hover:text-light-primary transition-colors">
              Course Packages
            </a>
            <a href="#workflow" className="hover:text-light-primary transition-colors">
              3·6·10 Training
            </a>
            <a href="#enquiry" className="hover:text-light-primary transition-colors">
              Enquire Now
            </a>
          </nav>

          <div className="flex items-center gap-gutter-sm shrink-0">
            <a
              href="#enquiry"
              className="hidden sm:inline-flex items-center justify-center gap-1.5 w-[144px] h-10 px-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-lg whitespace-nowrap hover:bg-light-surface-container transition-colors"
            >
              Book Callback
            </a>
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-1.5 w-[144px] h-10 px-gutter-md rounded border border-transparent bg-light-primary text-light-on-primary font-label text-label-lg whitespace-nowrap hover:bg-light-primary-container shadow-sm transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                login
              </span>
              <span>Login</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0B2E59] via-[#133C70] to-[#1A4D8F] text-white">
        <div
          className="h-1 bg-gradient-to-r from-[#B91C2B] via-[#E11D48] to-[#0B2E59]"
          aria-hidden="true"
        />
        <div className="max-w-7xl mx-auto px-gutter-md sm:px-gutter-lg py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
          <div className="lg:col-span-7 flex flex-col gap-gutter-md">
            <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-white/15 border border-white/25 font-label text-label-sm text-white/95">
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                verified
              </span>
              <span>
                {schoolSettings.branchName} · RTO {schoolSettings.rtoCode} Authorized School
              </span>
            </div>

            <h1 className="font-display text-display-lg-mobile sm:text-display-lg text-white leading-tight">
              From First Class to Driving Licence — Safe, Structured &amp; Confident.
            </h1>

            <p className="font-body text-body-lg text-white/85 max-w-2xl">
              {schoolSettings.schoolName} combines structured{" "}
              <strong className="font-semibold text-white">
                {schoolSettings.defaultTheoryCount} Theory ·{" "}
                {schoolSettings.defaultSimulatorCount} Simulator ·{" "}
                {schoolSettings.defaultOnroadCount} On-Road
              </strong>{" "}
              sessions with dual-control training vehicles and complete LLR &amp; Driving Licence support.
            </p>

            <div className="flex flex-wrap items-center gap-gutter-sm pt-gutter-xs">
              <Link
                href="/login"
                className="inline-flex items-center justify-center gap-2 w-full sm:w-[232px] h-12 px-5 rounded border border-transparent bg-white text-[#0B2E59] font-label text-label-lg whitespace-nowrap hover:bg-[#EAF0FA] shadow-md transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  login
                </span>
                <span>Staff &amp; Admin Login</span>
              </Link>
              <a
                href="#enquiry"
                className="inline-flex items-center justify-center gap-2 w-full sm:w-[232px] h-12 px-5 rounded border border-white/35 bg-white/10 text-white font-label text-label-lg whitespace-nowrap hover:bg-white/20 transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  call
                </span>
                <span>Request Callback</span>
              </a>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm pt-gutter-md border-t border-white/15">
              <div>
                <p className="font-headline text-headline-sm text-white tabular-nums">
                  {schoolSettings.defaultTheoryCount +
                    schoolSettings.defaultSimulatorCount +
                    schoolSettings.defaultOnroadCount}{" "}
                  Sessions
                </p>
                <p className="font-body text-body-sm text-white/75">Structured curriculum</p>
              </div>
              <div>
                <p className="font-headline text-headline-sm text-white">LLR &amp; DL</p>
                <p className="font-body text-body-sm text-white/75">End-to-end guidance</p>
              </div>
              <div>
                <p className="font-headline text-headline-sm text-white">Dual-Control</p>
                <p className="font-body text-body-sm text-white/75">Maintained cars</p>
              </div>
              <div>
                <p className="font-headline text-headline-sm text-white">08 AM – 06 PM</p>
                <p className="font-body text-body-sm text-white/75">Flexible hourly slots</p>
              </div>
            </div>
          </div>

          {/* Right Highlight Card */}
          <div className="lg:col-span-5">
            <div className="bg-white text-light-on-surface rounded-md border border-white/20 shadow-xl p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-sm">
                <div>
                  <p className="font-label text-label-sm text-light-tertiary uppercase tracking-wide">
                    Solamalai CRM &amp; Training
                  </p>
                  <h2 className="font-headline text-headline-sm text-light-on-surface">
                    Connected Student Journey
                  </h2>
                </div>
                <span className="w-10 h-10 rounded-md bg-light-secondary-container text-light-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    route
                  </span>
                </span>
              </div>

              <div className="flex flex-col gap-gutter-sm">
                {[
                  {
                    icon: "person_search",
                    title: "Enquiry & Follow-ups",
                    desc: "Instant course guidance and automated 3/6/9/12-day follow-ups.",
                  },
                  {
                    icon: "calendar_month",
                    title: "Hourly Class Scheduling",
                    desc: "Conflict-free Theory, Simulator, and On-Road slot bookings.",
                  },
                  {
                    icon: "badge",
                    title: "LLR & Driving Licence Tracking",
                    desc: "Live progress tracking from LLR issuance to DL test completion.",
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="flex items-start gap-gutter-sm p-gutter-sm rounded bg-light-surface-container-low"
                  >
                    <span className="w-9 h-9 rounded bg-white border border-light-outline-variant text-light-primary flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        {item.icon}
                      </span>
                    </span>
                    <div>
                      <p className="font-label text-label-lg text-light-on-surface">
                        {item.title}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <Link
                href="/login"
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-gutter-md rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  lock_open
                </span>
                <span>Open CRM Login</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Course Packages Section */}
      <section id="programs" className="max-w-7xl w-full mx-auto px-gutter-md sm:px-gutter-lg py-12 flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-end justify-between gap-gutter-sm">
          <div>
            <p className="font-label text-label-sm text-light-tertiary uppercase tracking-wide">
              Training Programs
            </p>
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Course &amp; Fee Packages
            </h2>
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Transparent fee structure with step-by-step classroom, simulator, and road coaching.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          {courses.map((course) => {
            const totalSessions =
              course.theorySessions +
              course.simulatorSessions +
              course.onroadSessions;
            return (
              <div
                key={course.id}
                className={`rounded-md bg-light-surface-container-lowest border p-gutter-lg flex flex-col justify-between gap-gutter-md shadow-sm ${
                  course.isPopular
                    ? "border-light-primary ring-1 ring-light-primary/20"
                    : "border-light-outline-variant"
                }`}
              >
                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-headline text-headline-sm text-light-on-surface">
                      {course.name}
                    </h3>
                    {course.isPopular && (
                      <span className="px-2 py-0.5 rounded-full bg-light-secondary-container text-light-primary font-label text-label-sm">
                        Popular
                      </span>
                    )}
                  </div>
                  <p className="font-headline text-headline-lg text-light-primary tabular-nums">
                    {formatINR(course.feeAmount)}
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                    {totalSessions > 0
                      ? `${course.theorySessions}T · ${course.simulatorSessions}S · ${course.onroadSessions}R (${course.sessionDurationMins} mins/session)`
                      : `Licence assistance (${course.sessionDurationMins} mins)`}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => selectPackageForEnquiry(course.name)}
                  className="w-full py-2 px-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-label text-label-md hover:border-light-primary hover:bg-light-secondary-container/40 transition-colors"
                >
                  Enquire for {course.name}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3-6-10 Learning Workflow */}
      <section id="workflow" className="bg-light-surface-container-low border-y border-light-outline-variant">
        <div className="max-w-7xl mx-auto px-gutter-md sm:px-gutter-lg py-12 flex flex-col gap-gutter-lg">
          <div>
            <p className="font-label text-label-sm text-light-tertiary uppercase tracking-wide">
              Structured Curriculum
            </p>
            <h2 className="font-headline text-headline-md text-light-on-surface">
              How Our 3 · 6 · 10 Training Works
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
            {TRAINING_STAGES.map((stage) => (
              <div
                key={stage.step}
                className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-sm shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`w-10 h-10 rounded-md flex items-center justify-center ${stage.accent}`}
                  >
                    <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                      {stage.icon}
                    </span>
                  </span>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant">
                    STAGE {stage.step} · {stage.sessions}
                  </span>
                </div>
                <h3 className="font-headline text-headline-sm text-light-on-surface">
                  {stage.title}
                </h3>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {stage.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Public Enquiry & Branch Details */}
      <section id="enquiry" className="max-w-7xl w-full mx-auto px-gutter-md sm:px-gutter-lg py-12 grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        <div className="lg:col-span-5 flex flex-col gap-gutter-md">
          <div>
            <p className="font-label text-label-sm text-light-tertiary uppercase tracking-wide">
              Visit or Call Us
            </p>
            <h2 className="font-headline text-headline-md text-light-on-surface">
              {schoolSettings.schoolName}
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant mt-1">
              Drop your contact details and preferred package, and our Madurai admissions desk will reach out with batch timings.
            </p>
          </div>

          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-sm shadow-sm">
            <div className="flex items-start gap-gutter-sm">
              <span className="material-symbols-outlined text-[20px] text-light-primary mt-0.5" aria-hidden="true">
                location_on
              </span>
              <div>
                <p className="font-label text-label-md text-light-on-surface">Branch &amp; RTO</p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {schoolSettings.branchName} · RTO {schoolSettings.rtoCode}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {schoolSettings.address}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-gutter-sm">
              <span className="material-symbols-outlined text-[20px] text-light-primary mt-0.5" aria-hidden="true">
                schedule
              </span>
              <div>
                <p className="font-label text-label-md text-light-on-surface">Working hours</p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {schoolSettings.workingHours}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-gutter-sm">
              <span className="material-symbols-outlined text-[20px] text-light-primary mt-0.5" aria-hidden="true">
                call
              </span>
              <div>
                <p className="font-label text-label-md text-light-on-surface">Admissions helpline</p>
                <p className="font-mono text-mono-md text-light-on-surface">
                  {schoolSettings.phone}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7">
          <form
            onSubmit={handleEnquirySubmit}
            className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
          >
            <div>
              <h3 className="font-headline text-headline-sm text-light-on-surface">
                Request Admission Callback
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Directly logged to our CRM admissions team.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Full name</span>
                <input
                  type="text"
                  required
                  value={prospectName}
                  onChange={(e) => setProspectName(e.target.value)}
                  placeholder="Enter your name"
                  className="rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-2 font-body text-body-md text-light-on-surface"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Mobile number</span>
                <input
                  type="tel"
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-2 font-mono text-mono-md text-light-on-surface"
                />
              </label>
            </div>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Preferred package</span>
              <select
                value={courseInterest}
                onChange={(e) => setCourseInterest(e.target.value)}
                className="rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-2 font-body text-body-md text-light-on-surface"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name} ({formatINR(c.feeAmount)})
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                Preferred time / message (optional)
              </span>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Morning or evening batch preference, LLR status, etc."
                className="rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-2 font-body text-body-md text-light-on-surface"
              />
            </label>

            {submitError && (
              <p role="alert" className="font-label text-label-md text-light-error">
                {submitError}
              </p>
            )}
            {submitMsg && (
              <p role="status" className="font-label text-label-md text-success">
                {submitMsg}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container disabled:opacity-60 transition-colors"
              >
                {submitting ? "Sending..." : "Submit Enquiry"}
              </button>
              <Link
                href="/login"
                className="font-label text-label-md text-light-primary hover:underline"
              >
                Staff member? Go to Login →
              </Link>
            </div>
          </form>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-light-outline-variant bg-light-surface-container-lowest">
        <div className="max-w-7xl mx-auto px-gutter-md sm:px-gutter-lg py-gutter-md flex flex-col items-center justify-center gap-1 text-center">
          <p className="font-body text-body-sm text-light-on-surface-variant">
            © 2026 Solamalai driving school. All rights reserved.
          </p>
          <a
            href="https://www.tinkrspace.com"
            target="_blank"
            rel="noopener noreferrer"
            className="font-body text-body-sm text-light-on-surface-variant hover:text-light-primary hover:underline transition-colors"
          >
            powered by TINKR
          </a>
        </div>
      </footer>
    </div>
  );
}
