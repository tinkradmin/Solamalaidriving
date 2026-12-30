"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { UserRole } from "@/types/crm";

interface NavItem {
  href: string;
  label: string;
  icon: string;
  roles: UserRole[];
  badge?: number;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard", roles: ["admin"] },
  { href: "/manager", label: "Operations overview", icon: "analytics", roles: ["manager"] },
  { href: "/enquiries", label: "Enquiries", icon: "person_search", roles: ["admin"] },
  { href: "/admissions", label: "Admissions & students", icon: "school", roles: ["admin", "manager"] },
  { href: "/classes", label: "Classes & calendar", icon: "calendar_month", roles: ["admin", "manager"] },
  { href: "/tracking", label: "Course tracking", icon: "route", roles: ["admin", "manager"] },
  { href: "/vehicles", label: "Vehicles & tutors", icon: "directions_car", roles: ["admin", "manager"] },
  { href: "/finance", label: "Finance", icon: "account_balance_wallet", roles: ["admin"] },
  { href: "/reports", label: "Reports", icon: "assessment", roles: ["admin", "manager"] },
  { href: "/settings", label: "Settings", icon: "settings", roles: ["admin", "manager"] },
];

export interface CrmShellProps {
  title: string;
  subtitle: string;
  user: {
    fullName: string;
    email: string;
    role: UserRole;
    branch: string;
    mode: "supabase" | "preview";
  };
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  dueEnquiryCount?: number;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  children: React.ReactNode;
}

export function CrmShell({
  title,
  subtitle,
  user,
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search register no. or name...",
  dueEnquiryCount,
  primaryActionLabel,
  onPrimaryAction,
  children,
}: CrmShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const initials = user.fullName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const navContent = (
    <>
      <div className="flex flex-col gap-gutter-lg p-gutter-md">
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            window.location.reload();
          }}
          title="Refresh page"
          aria-label="Refresh current page"
          className="flex flex-col gap-1 px-gutter-sm py-gutter-xs text-left w-full cursor-pointer"
        >
          <div className="w-full rounded-md bg-white border border-light-outline-variant shadow-sm px-2.5 py-2 flex items-center justify-center">
            <Image
              src="/logo-sidebar.png"
              alt="Solamalai Driving School logo"
              width={1104}
              height={288}
              priority
              className="w-full h-9 object-contain"
            />
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant px-0.5 leading-tight">
            {user.role === "admin" ? "Driving School CRM" : "Operations Portal"}
          </p>
        </button>

        <nav aria-label="Main navigation" className="flex flex-col gap-1">
          {visibleItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const showBadge = item.href === "/enquiries" && (dueEnquiryCount ?? 0) > 0;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`flex items-center justify-between gap-gutter-sm px-gutter-sm py-gutter-sm rounded-md font-label text-label-lg transition-all duration-state-change ${
                  active
                    ? "bg-gradient-to-r from-[#0B2E59] to-[#174680] text-white shadow-sm"
                    : "text-light-on-surface-variant hover:bg-white hover:text-light-on-surface hover:shadow-sm"
                }`}
              >
                <span className="flex items-center gap-gutter-sm min-w-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className="truncate">{item.label}</span>
                </span>
                {showBadge && (
                  <span
                    role="status"
                    className={`inline-flex items-center justify-center min-w-[20px] h-5 px-gutter-xs rounded-full font-label text-label-sm tabular-nums ${
                      active
                        ? "bg-light-tertiary text-light-on-tertiary"
                        : "bg-light-tertiary-container text-light-on-tertiary-container"
                    }`}
                  >
                    {dueEnquiryCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="p-gutter-md border-t border-light-outline-variant flex flex-col gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm bg-white border border-light-outline-variant rounded-md p-2.5 shadow-sm">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#0B2E59] to-[#174680] text-white flex items-center justify-center font-label text-label-md shrink-0">
            {initials || "SD"}
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-label text-label-md text-light-on-surface truncate">
              {user.fullName}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant truncate capitalize">
              {user.role} · {user.branch}
            </p>
          </div>
        </div>
        <div className="flex items-center justify-between gap-gutter-xs">
          <span
            className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${
              user.mode === "supabase"
                ? "bg-success-container text-on-success-container"
                : "bg-warning-container text-on-warning-container"
            }`}
          >
            {user.mode === "supabase" ? "Supabase Live" : "Local Preview"}
          </span>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded text-light-on-surface-variant hover:bg-red-50 hover:text-red-700 font-label text-label-sm transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              logout
            </span>
            <span>{loggingOut ? "Signing out..." : "Logout"}</span>
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="min-h-screen flex bg-light-surface">
      {/* Persistent Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 min-h-screen bg-light-surface-container-low border-r border-light-outline-variant shadow-[1px_0_10px_rgba(11,46,89,0.04)] justify-between sticky top-0 h-screen overflow-y-auto">
        {navContent}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[85vw] bg-light-surface-container-low border-r border-light-outline-variant shadow-xl flex flex-col justify-between min-h-screen overflow-y-auto">
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Workspace Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-light-outline-variant shadow-[0_1px_4px_rgba(11,46,89,0.04)] px-gutter-lg py-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-sm">
              <button
                type="button"
                aria-label="Open navigation menu"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant hover:bg-light-surface-container"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  menu
                </span>
              </button>
              <div>
                <h1 className="font-headline text-headline-md text-light-on-surface">
                  {title}
                </h1>
                <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                  {subtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-gutter-sm">
              {onSearchChange && (
                <div className="hidden sm:flex items-center gap-gutter-sm px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-container-low w-64 focus-within:bg-white focus-within:border-light-primary focus-within:ring-2 focus-within:ring-light-primary/15 transition-all">
                  <span
                    className="material-symbols-outlined text-[18px] text-light-on-surface-variant"
                    aria-hidden="true"
                  >
                    search
                  </span>
                  <input
                    type="search"
                    value={searchValue || ""}
                    onChange={(e) => onSearchChange(e.target.value)}
                    aria-label={searchPlaceholder}
                    placeholder={searchPlaceholder}
                    className="w-full bg-transparent border-0 p-0 font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:ring-0 focus:shadow-none"
                  />
                </div>
              )}

              <Link
                href="/reports"
                className="inline-flex items-center justify-center gap-gutter-xs px-gutter-sm py-gutter-sm rounded-md border border-light-outline-variant bg-white text-light-primary hover:bg-light-surface-container shadow-sm font-label text-label-md transition-colors duration-state-change whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  download
                </span>
                <span>Report (Excel)</span>
              </Link>

              {primaryActionLabel && onPrimaryAction && (
                <button
                  type="button"
                  onClick={onPrimaryAction}
                  className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-md bg-gradient-to-r from-[#0B2E59] to-[#174680] text-white font-label text-label-lg hover:opacity-95 shadow-sm transition-all duration-state-change whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    add
                  </span>
                  <span>{primaryActionLabel}</span>
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-gutter-lg flex flex-col gap-gutter-lg max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
