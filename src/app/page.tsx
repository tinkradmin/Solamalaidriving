import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth/session";
import { defaultHomeForRole } from "@/lib/auth/rbac";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentSession();
  if (user) {
    redirect(defaultHomeForRole(user.role));
  }
  redirect("/login");
}
