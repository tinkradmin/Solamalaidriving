import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { CrmDatabase } from "@/lib/data/seed-data";

const STATE_BUCKET = "crm-state";
const STATE_OBJECT_KEY = "preview-db.json";

const globalForRemote = globalThis as typeof globalThis & {
  __solamalaiRemoteClient?: SupabaseClient | null;
  __solamalaiBucketReady?: boolean;
};

export function isRemoteStoreEnabled(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return Boolean(url && serviceKey && url.startsWith("http"));
}

function getRemoteClient(): SupabaseClient | null {
  if (!isRemoteStoreEnabled()) return null;
  if (!globalForRemote.__solamalaiRemoteClient) {
    globalForRemote.__solamalaiRemoteClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!.trim(),
      process.env.SUPABASE_SERVICE_ROLE_KEY!.trim(),
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
        global: {
          fetch: (input, init) =>
            fetch(input, {
              ...init,
              cache: "no-store",
            }),
        },
      }
    );
  }
  return globalForRemote.__solamalaiRemoteClient;
}

async function ensureStateBucket(client: SupabaseClient): Promise<boolean> {
  if (globalForRemote.__solamalaiBucketReady) return true;
  try {
    const { data } = await client.storage.getBucket(STATE_BUCKET);
    if (data) {
      globalForRemote.__solamalaiBucketReady = true;
      return true;
    }
    const { error } = await client.storage.createBucket(STATE_BUCKET, {
      public: false,
    });
    if (!error || error.message.toLowerCase().includes("already")) {
      globalForRemote.__solamalaiBucketReady = true;
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function loadRemoteDb(): Promise<CrmDatabase | null> {
  const client = getRemoteClient();
  if (!client) return null;
  try {
    const ok = await ensureStateBucket(client);
    if (!ok) return null;

    const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!.trim().replace(/\/+$/, "");
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!.trim();
    const res = await fetch(
      `${baseUrl}/storage/v1/object/${STATE_BUCKET}/${STATE_OBJECT_KEY}?t=${Date.now()}`,
      {
        headers: {
          Authorization: `Bearer ${serviceKey}`,
          apikey: serviceKey,
          "Cache-Control": "no-cache, no-store, max-age=0",
          Pragma: "no-cache",
        },
        cache: "no-store",
      }
    );
    if (!res.ok) return null;
    const text = await res.text();
    if (!text) return null;
    return JSON.parse(text) as CrmDatabase;
  } catch {
    return null;
  }
}

export async function saveRemoteDb(db: CrmDatabase): Promise<boolean> {
  const client = getRemoteClient();
  if (!client) return false;
  try {
    const ok = await ensureStateBucket(client);
    if (!ok) return false;
    const body = Buffer.from(JSON.stringify(db), "utf8");
    const { error } = await client.storage
      .from(STATE_BUCKET)
      .upload(STATE_OBJECT_KEY, body, {
        contentType: "application/json",
        upsert: true,
        cacheControl: "no-cache, no-store, max-age=0",
      });
    return !error;
  } catch {
    return false;
  }
}
