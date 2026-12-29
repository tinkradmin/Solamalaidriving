import { readDb } from "@/lib/data/store";
import { LandingClient } from "@/components/LandingClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const db = await readDb();
  return (
    <LandingClient
      schoolSettings={db.schoolSettings}
      courses={db.courses.filter((c) => c.active)}
    />
  );
}
