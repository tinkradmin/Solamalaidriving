import fs from "fs/promises";
import path from "path";
import { getServiceClient, isSupabaseBackendEnabled } from "@/lib/data/supabase-db";

/**
 * File storage for uploads (vehicle/tutor photos, RC books, student documents).
 *  - Supabase configured -> private bucket `crm-files` (works on Vercel's read-only filesystem).
 *  - Otherwise           -> .data/ on local disk (local preview mode).
 *
 * Keys look like `uploads/vehicles/123-photo.png` or `documents/<studentId>/123-llr.pdf`.
 */

export const STORAGE_BUCKET = "crm-files";
export const LOCAL_DATA_DIR = path.join(process.cwd(), ".data");

/** Reject anything that could escape the storage root. */
export function isSafeKey(key: string): boolean {
  if (!key || key.startsWith("/") || key.includes("\\") || key.includes("\0")) return false;
  return key.split("/").every((seg) => seg !== "" && seg !== "." && seg !== "..");
}

export async function putFile(key: string, data: Buffer, contentType?: string): Promise<void> {
  if (!isSafeKey(key)) throw new Error("Invalid storage key");
  if (isSupabaseBackendEnabled()) {
    const { error } = await getServiceClient()
      .storage.from(STORAGE_BUCKET)
      .upload(key, data, {
        contentType: contentType || "application/octet-stream",
        upsert: true,
      });
    if (error) throw new Error(`Supabase storage upload failed: ${error.message}`);
    return;
  }
  const target = path.join(LOCAL_DATA_DIR, key);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, data);
}

/**
 * Reads a stored file. Legacy preview-mode records saved an absolute disk path as the key; those
 * are still readable in local mode.
 */
export async function getFile(key: string): Promise<Buffer<ArrayBuffer>> {
  if (isSupabaseBackendEnabled()) {
    if (!isSafeKey(key)) throw new Error("Invalid storage key");
    const { data, error } = await getServiceClient().storage.from(STORAGE_BUCKET).download(key);
    if (error || !data) throw new Error(error?.message || "File not found");
    return Buffer.from(await data.arrayBuffer());
  }
  if (path.isAbsolute(key)) return fs.readFile(key);
  if (!isSafeKey(key)) throw new Error("Invalid storage key");
  return fs.readFile(path.join(LOCAL_DATA_DIR, key));
}
