"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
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
  const router = useRouter();
  const [entries, setEntries] = useState<IncomeExpenseEntry[]>(initialEntries);
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | "income" | "expense">("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Add form
  const [txType, setTxType] = useState<"income" | "expense">("expense");
  const [category, setCategory] = useState("Fuel");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [txDate, setTxDate] = useState(today);
  const [mode, setMode] = useState<PaymentMode>("Cash");
  const [refNo, setRefNo] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
    setToast("Transaction recorded & audit logged.");
    router.refresh();
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/finance?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setEntries((prev) => prev.filter((item) => item.id !== id));
      setToast("Entry removed (logged in audit trail).");
      router.refresh();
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
          onClick={() => document.getElementById("fin-desc")?.focus()}
          className="h-full text-left bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary rounded-md p-gutter-md flex items-center gap-gutter-md transition-colors duration-state-change"
        >
          <span className="w-11 h-11 rounded bg-light-tertiary-container text-light-on-tertiary-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">receipt_long</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-light-on-surface">Log expense</p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Fuel, service or rent</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setKindFilter("income")}
          className={`h-full text-left bg-light-surface-container-lowest rounded-md p-gutter-md flex items-center gap-gutter-md transition-colors duration-state-change ${
            kindFilter === "income" ? "border-2 border-light-primary" : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded bg-success-container text-on-success-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">trending_up</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              Income: {formatINR(totalIncome)}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Filter fee receipts</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setKindFilter("expense")}
          className={`h-full text-left bg-light-surface-container-lowest rounded-md p-gutter-md flex items-center gap-gutter-md transition-colors duration-state-change ${
            kindFilter === "expense" ? "border-2 border-light-primary" : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">trending_down</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              Expenses: {formatINR(totalExpenses)}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Filter branch costs</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setKindFilter("all")}
          className={`h-full text-left bg-light-surface-container-lowest rounded-md p-gutter-md flex items-center gap-gutter-md transition-colors duration-state-change ${
            kindFilter === "all" ? "border-2 border-light-primary" : "border border-light-outline-variant hover:border-light-primary"
          }`}
        >
          <span className="w-11 h-11 rounded bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">account_balance</span>
          </span>
          <div>
            <p className="font-headline text-label-lg text-light-on-surface tabular-nums">
              Net: {formatINR(netBalance)}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Show all entries</p>
          </div>
        </button>
      </section>

      {/* Master-Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <section className="lg:col-span-8 bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
          <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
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
                className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm py-1"
              />
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                aria-label="To date"
                className="rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm py-1"
              />
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded border border-light-outline-variant font-label text-label-sm text-light-primary hover:bg-light-surface-container"
              >
                <span className="material-symbols-outlined text-[16px]">download</span>
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Date</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Description &amp; category</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">Type</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right whitespace-nowrap">Amount</th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-light-surface-container-low">
                    <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                      {formatDateDisplay(item.transactionDate)}
                    </td>
                    <td className="px-gutter-md py-gutter-sm">
                      <p className="font-label text-label-lg text-light-on-surface">{item.description}</p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {item.category} · {item.paymentMode}
                        {item.referenceNumber ? ` · ${item.referenceNumber}` : ""}
                      </p>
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
                        className="p-1 text-light-on-surface-variant hover:text-light-error"
                      >
                        <span className="material-symbols-outlined text-[18px]">delete</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right 4 Cols: Add Transaction */}
        <section className="lg:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <header>
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Add transaction
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Record other income or branch expense
            </p>
          </header>

          <form onSubmit={handleAddEntry} className="flex flex-col gap-gutter-sm">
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

            <button
              type="submit"
              className="w-full py-gutter-sm px-gutter-md rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change"
            >
              Add to ledger
            </button>

            {error && <p className="font-label text-label-md text-light-error">{error}</p>}
            {toast && <p className="font-label text-label-md text-success">{toast}</p>}
          </form>
        </section>
      </div>
    </CrmShell>
  );
}
