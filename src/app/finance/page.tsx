import React from "react";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth/session";
import { readDb } from "@/lib/data/store";
import { todayIsoDate } from "@/lib/format";
import { FinanceClient } from "@/components/FinanceClient";

export const dynamic = "force-dynamic";

export default async function FinancePage() {
  const user = await getCurrentSession();
  if (!user) redirect("/login");
  if (user.role !== "admin" && user.role !== "owner") redirect("/manager");

  const db = await readDb();
  return (
    <FinanceClient
      user={user}
      today={todayIsoDate()}
      initialEntries={db.incomeExpenses}
    />
  );
}
