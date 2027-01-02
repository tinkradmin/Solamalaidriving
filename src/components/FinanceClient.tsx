"use client";

import React, { useEffect, useState } from "react";
import { CrmShell } from "@/components/CrmShell";
import { StatusBadge } from "@/components/StatusBadge";
import { SessionUser } from "@/lib/auth/session";
import { IncomeExpenseEntry, PaymentMode } from "@/types/crm";
import { formatDateDisplay, formatINR } from "@/lib/format";

interface FinanceClientProps {
  user: SessionUser;
  today: string;
  initialEntries: IncomeExpenseEntry[];
}

export function FinanceClient({
  user,
  today,
  initialEntries,
}: FinanceClientProps) {
  const [entries, setEntries] = useState<IncomeExpenseEntry[]>(initialEntries);
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | "income" | "expense">("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Add form modal
  const [addTxOpen, setAddTxOpen] = useState(false);
  const [txType, setTxType] = useState<"income" | "expense">("expense");
  const [category, setCategory] = useState("Fuel");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [txDate, setTxDate] = useState(today);
  const [mode, setMode] = useState<PaymentMode>("Cash");
  const [refNo, setRefNo] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!addTxOpen) return;
    function onKeyDown(ev: KeyboardEvent) {
      if (ev.key === "Escape") setAddTxOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [addTxOpen]);

  function openAddModal(presetType: "income" | "expense" = "expense") {
    setTxType(presetType);
    setCategory(presetType === "income" ? "LLR / RTO Services" : "Fuel");
    setError(null);
    setAddTxOpen(true);
  }

  const filtered = entries.filter((e) => {
    if (kindFilter !== "all" && e.transactionType !== kindFilter) return false;
    if (dateFrom && e.transactionDate < dateFrom) return false;
    if (dateTo && e.transactionDate > dateTo) return false;
    const q = search.trim().toLowerCase();
    if (
      q &&
      !e.description.toLowerCase().includes(q) &&
      !e.category.toLowerCase().includes(q) &&
      !e.referenceNumber.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  const totalIncome = filtered
    .filter((e) => e.transactionType === "income")
    .reduce((s, e) => s + e.amount, 0);
  const totalExpenses = filtered
    .filter((e) => e.transactionType === "expense")
    .reduce((s, e) => s + e.amount, 0);
  const netBalance = totalIncome - totalExpenses;
  const totalVolume = totalIncome + totalExpenses;
  const incomePct = totalVolume > 0 ? Math.round((totalIncome / totalVolume) * 100) : 0;
  const expensePct = totalVolume > 0 ? 100 - incomePct : 0;

  const paymentModes: PaymentMode[] = ["UPI / GPay", "Cash", "Card", "Bank Transfer"];
  const modeTotals = paymentModes.map((pm) => ({
    mode: pm,
    total: filtered
      .filter((e) => e.paymentMode === pm)
      .reduce((s, e) => s + e.amount, 0),
    count: filtered.filter((e) => e.paymentMode === pm).length,
  }));

  const categoryMap = new Map<string, { amount: number; type: "income" | "expense" }>();
  for (const item of filtered) {
    const prev = categoryMap.get(item.category);
    if (prev) {
      prev.amount += item.amount;
    } else {
      categoryMap.set(item.category, { amount: item.amount, type: item.transactionType });
    }
  }
  const topCategories = Array.from(categoryMap.entries())
    .sort((a, b) => b[1].amount - a[1].amount)
    .slice(0, 4);

  async function handleAddEntry(e: React.FormEvent) {
    e.preventDefault();
    setToast(null);
    setError(null);
    const res = await fetch("/api/finance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transactionType: txType,
        category,
        description,
        amount: Number(amount),
        transactionDate: txDate,
        paymentMode: mode,
        referenceNumber: refNo,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Unable to record transaction");
      return;
    }
    setEntries((prev) => [data.entry, ...prev]);
    setDescription("");
    setAmount("");
    setRefNo("");
    setAddTxOpen(false);
    setToast("Transaction recorded & audit logged.");
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/finance?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setEntries((prev) => prev.filter((item) => item.id !== id));
      setToast("Entry removed (logged in audit trail).");
    }
  }

  function handleExportCsv() {
    const header = ["Date", "Type", "Category", "Description", "Mode", "Reference", "Amount"];
    const rows = filtered.map((e) => [
      e.transactionDate,
      e.transactionType,
      e.category,
      `"${e.description.replace(/"/g, '""')}"`,
      e.paymentMode,
      e.referenceNumber,
      String(e.transactionType === "income" ? e.amount : -e.amount),
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `solamalai-finance-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <CrmShell
      title="Income & expenses"
      subtitle={`${formatDateDisplay(today)} · Cashflow & monthly ledger`}
      user={user}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search receipt or expense..."
    >
      {/* Quick-Action & Summary Cards */}
      <section aria-label="Quick actions" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <button
          type="button"
          onClick={() => openAddModal("expense")}
          style={{ animationDelay: "0ms" }}
          className="group animate-fade-slide-up h-full text-left bg-gradient-to-br from-[#0B2E59] to-[#174680] text-white shadow-sm hover:shadow-lg hover:-translate-y-1 active:scale-[0.99] rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-200"
        >
          <span className="w-11 h-11 rounded-md bg-white/15 border border-white/20 text-white flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-200">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">receipt_long</span>
          </span>
          <div className="min-w-0">
            <p className="font-headline text-label-lg text-white">Add transaction</p>
            <p className="font-body text-body-sm text-white/80">Log fuel, service, or fee income</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setKindFilter("income")}
          style={{ animationDelay: "50ms" }}
          className={`group animate-fade-slide-up h-full text-left bg-light-surface-container-lowest shadow-sm hover:shadow-md hover:-translate-y-1 active:scale-[0.99] rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-200 ${
            kindFilter === "income"
              ? "border-2 border-light-primary ring-2 ring-light-primary/15"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-200">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">trending_up</span>
          </span>
          <div className="min-w-0">
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              Income: {formatINR(totalIncome)}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Filter fee receipts</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setKindFilter("expense")}
          style={{ animationDelay: "100ms" }}
          className={`group animate-fade-slide-up h-full text-left bg-light-surface-container-lowest shadow-sm hover:shadow-md hover:-translate-y-1 active:scale-[0.99] rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-200 ${
            kindFilter === "expense"
              ? "border-2 border-light-primary ring-2 ring-light-primary/15"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-200">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">trending_down</span>
          </span>
          <div className="min-w-0">
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              Expenses: {formatINR(totalExpenses)}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Filter branch costs</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setKindFilter("all")}
          style={{ animationDelay: "150ms" }}
          className={`group animate-fade-slide-up h-full text-left bg-light-surface-container-lowest shadow-sm hover:shadow-md hover:-translate-y-1 active:scale-[0.99] rounded-md p-gutter-md flex items-center gap-gutter-md transition-all duration-200 ${
            kindFilter === "all"
              ? "border-2 border-light-primary ring-2 ring-light-primary/15"
              : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded-md bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-200">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">account_balance</span>
          </span>
          <div className="min-w-0">
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              Net: {formatINR(netBalance)}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Show all entries</p>
          </div>
        </button>
      </section>

      {/* Cashflow Overview Widgets */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-md items-stretch">
        {/* Widget 1: Cashflow Ratio */}
        <article
          style={{ animationDelay: "180ms" }}
          className="animate-fade-slide-up bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md shadow-sm hover:shadow-md transition-shadow duration-200 flex flex-col justify-between gap-gutter-sm"
        >
          <div className="flex items-center justify-between gap-gutter-sm">
            <div>
              <h3 className="font-headline text-label-lg text-light-on-surface">Cashflow ratio</h3>
              <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                {filtered.length} ledger {filtered.length === 1 ? "entry" : "entries"} in view
              </p>
            </div>
            <span className="w-9 h-9 rounded-md bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">balance</span>
            </span>
          </div>
          <div>
            <div className="flex items-center justify-between font-label text-label-sm mb-1.5">
              <span className="text-emerald-700 tabular-nums">Income {incomePct}%</span>
              <span className="text-amber-700 tabular-nums">Expenses {expensePct}%</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-light-surface-container overflow-hidden flex">
              <div
                className="h-full bg-emerald-600 transition-all duration-500"
                style={{ width: `${incomePct}%` }}
              />
              <div
                className="h-full bg-amber-500 transition-all duration-500"
                style={{ width: `${expensePct}%` }}
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-gutter-xs pt-1 border-t border-light-outline-variant/60">
            <span className="font-body text-body-sm text-light-on-surface-variant">Quick log:</span>
            <div className="flex items-center gap-gutter-xs">
              <button
                type="button"
                onClick={() => openAddModal("income")}
                className="px-2.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-label text-label-sm hover:bg-emerald-100 transition-colors"
              >
                + Income
              </button>
              <button
                type="button"
                onClick={() => openAddModal("expense")}
                className="px-2.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-label text-label-sm hover:bg-amber-100 transition-colors"
              >
                + Expense
              </button>
            </div>
          </div>
        </article>

        {/* Widget 2: Payment Modes Breakdown */}
        <article
          style={{ animationDelay: "220ms" }}
          className="animate-fade-slide-up bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md shadow-sm hover:shadow-md transition-shadow duration-200 flex flex-col justify-between gap-gutter-sm"
        >
          <div className="flex items-center justify-between gap-gutter-sm">
            <div>
              <h3 className="font-headline text-label-lg text-light-on-surface">Payment modes</h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Volume by collection &amp; payout mode
              </p>
            </div>
            <span className="w-9 h-9 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">payments</span>
            </span>
          </div>
          <div className="grid grid-cols-2 gap-gutter-xs">
            {modeTotals.map((m) => (
              <div
                key={m.mode}
                className="rounded bg-light-surface-container-low p-gutter-xs border border-light-outline-variant/60 flex flex-col"
              >
                <span className="font-label text-[11px] text-light-on-surface-variant truncate">
                  {m.mode} ({m.count})
                </span>
                <span className="font-mono text-label-md text-light-on-surface tabular-nums">
                  {formatINR(m.total)}
                </span>
              </div>
            ))}
          </div>
        </article>

        {/* Widget 3: Top Categories */}
        <article
          style={{ animationDelay: "260ms" }}
          className="animate-fade-slide-up bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md shadow-sm hover:shadow-md transition-shadow duration-200 flex flex-col justify-between gap-gutter-sm"
        >
          <div className="flex items-center justify-between gap-gutter-sm">
            <div>
              <h3 className="font-headline text-label-lg text-light-on-surface">Top categories</h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Highest ledger movement by category
              </p>
            </div>
            <span className="w-9 h-9 rounded-md bg-light-tertiary-container text-light-on-tertiary-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">category</span>
            </span>
          </div>
          {topCategories.length === 0 ? (
            <p className="font-body text-body-sm text-light-on-surface-variant">
              No transactions recorded for this filter yet.
            </p>
          ) : (
            <div className="flex flex-col gap-1.5">
              {topCategories.map(([catName, info]) => (
                <div
                  key={catName}
                  className="flex items-center justify-between text-body-sm px-2 py-1 rounded bg-light-surface-container-low/80"
                >
                  <span className="font-label text-label-sm text-light-on-surface truncate">{catName}</span>
                  <span
                    className={`font-mono text-mono-sm tabular-nums ${
                      info.type === "income" ? "text-success" : "text-light-error"
                    }`}
                  >
                    {info.type === "income" ? "+" : "-"}
                    {formatINR(info.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>

      {toast && (
        <p
          role="status"
          className="animate-fade-slide-up rounded border border-emerald-300 bg-emerald-50 px-gutter-md py-gutter-sm font-label text-label-md text-emerald-900"
        >
          {toast}
        </p>
      )}

      {/* Full-Width Financial Ledger */}
      <section
        style={{ animationDelay: "300ms" }}
        className="animate-fade-slide-up w-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-sm overflow-hidden"
      >
        <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant bg-light-surface-container-low/40 flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Financial ledger
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Student fee receipts &amp; operating expenses
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-xs">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="From date"
              className="rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm py-1"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="To date"
              className="rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm py-1"
            />
            {(dateFrom || dateTo || kindFilter !== "all" || search.trim() !== "") && (
              <button
                type="button"
                onClick={() => {
                  setDateFrom("");
                  setDateTo("");
                  setKindFilter("all");
                  setSearch("");
                }}
                className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface hover:bg-light-surface-container"
              >
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-primary hover:bg-light-surface-container"
            >
              <span className="material-symbols-outlined text-[16px]">download</span>
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => openAddModal("expense")}
              className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">add</span>
              <span>Add transaction</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Date</th>
                <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Description &amp; category</th>
                <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Mode &amp; ref</th>
                <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Type</th>
                <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right whitespace-nowrap">Amount</th>
                <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-gutter-lg py-gutter-xl text-center">
                    <p className="font-headline text-label-lg text-light-on-surface">
                      No financial entries found
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                      Adjust your date range or add a new income/expense entry.
                    </p>
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-light-surface-container-low transition-colors">
                    <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                      {formatDateDisplay(item.transactionDate)}
                    </td>
                    <td className="px-gutter-md py-gutter-sm">
                      <p className="font-label text-label-lg text-light-on-surface">{item.description}</p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">{item.category}</p>
                    </td>
                    <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant whitespace-nowrap">
                      <span>{item.paymentMode}</span>
                      {item.referenceNumber && (
                        <span className="ml-1.5 font-mono text-[11px] text-light-primary">
                          · {item.referenceNumber}
                        </span>
                      )}
                    </td>
                    <td className="px-gutter-md py-gutter-sm">
                      <StatusBadge
                        label={item.transactionType === "income" ? "Income" : "Expense"}
                        tone={item.transactionType === "income" ? "success" : "warning"}
                      />
                    </td>
                    <td
                      className={`px-gutter-md py-gutter-sm font-mono text-mono-md text-right tabular-nums whitespace-nowrap ${
                        item.transactionType === "income" ? "text-success" : "text-light-error"
                      }`}
                    >
                      {item.transactionType === "income" ? "+" : "-"}
                      {formatINR(item.amount)}
                    </td>
                    <td className="px-gutter-md py-gutter-sm text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        aria-label={`Delete ${item.description}`}
                        className="p-1 text-light-on-surface-variant hover:text-light-error transition-colors"
                      >
                        <span className="material-symbols-outlined text-[18px]">delete</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add Transaction Popup Modal */}
      {addTxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-transaction-title"
          className="animate-backdrop-fade fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-gutter-md"
          onClick={() => setAddTxOpen(false)}
        >
          <section
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop w-full max-w-lg max-h-[90vh] bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-2xl overflow-hidden flex flex-col"
          >
            <header className="bg-gradient-to-r from-[#0B2E59] to-[#174680] text-white p-gutter-lg flex items-center justify-between gap-gutter-sm shrink-0">
              <div>
                <h2 id="add-transaction-title" className="font-headline text-headline-sm text-white">
                  Add transaction
                </h2>
                <p className="font-body text-body-sm text-white/80">
                  Record other income or branch expense
                </p>
              </div>
              <button
                type="button"
                aria-label="Close transaction popup"
                onClick={() => setAddTxOpen(false)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
              </button>
            </header>

            <form onSubmit={handleAddEntry} className="p-gutter-lg flex flex-col gap-gutter-sm overflow-y-auto">
              <div className="grid grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">Type</span>
                  <select
                    value={txType}
                    onChange={(e) => {
                      const v = e.target.value as "income" | "expense";
                      setTxType(v);
                      setCategory(v === "income" ? "LLR / RTO Services" : "Fuel");
                    }}
                    className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                  >
                    <option value="expense">Expense</option>
                    <option value="income">Income</option>
                  </select>
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">Category</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                  >
                    {txType === "expense" ? (
                      <>
                        <option>Fuel</option>
                        <option>Vehicle Maintenance</option>
                        <option>Rent &amp; Utilities</option>
                        <option>Staff Payroll</option>
                        <option>Office Supplies</option>
                      </>
                    ) : (
                      <>
                        <option>Student Fees</option>
                        <option>LLR / RTO Services</option>
                        <option>Extra Practice Sessions</option>
                        <option>Other Income</option>
                      </>
                    )}
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Description</span>
                <input
                  id="fin-desc"
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Fuel · Swift TN 58 BX 4920"
                  className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-md"
                />
              </label>

              <div className="grid grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">Amount (₹)</span>
                  <input
                    type="number"
                    min={1}
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="1500"
                    className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-md tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">Date</span>
                  <input
                    type="date"
                    required
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">Mode</span>
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value as PaymentMode)}
                    className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm"
                  >
                    <option>Cash</option>
                    <option>UPI / GPay</option>
                    <option>Card</option>
                    <option>Bank Transfer</option>
                  </select>
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">Reference</span>
                  <input
                    type="text"
                    value={refNo}
                    onChange={(e) => setRefNo(e.target.value)}
                    placeholder="Bill / Voucher no."
                    className="rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-sm"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setAddTxOpen(false)}
                  className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low font-label text-label-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-gutter-lg py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change"
                >
                  Add to ledger
                </button>
              </div>

              {error && <p className="font-label text-label-md text-light-error">{error}</p>}
            </form>
          </section>
        </div>
      )}
    </CrmShell>
  );
}
