import { UserRole } from "@/types/crm";

export const PREVIEW_SESSION_COOKIE = "solamalai_preview_session";
export const SIGNED_CRM_SESSION_COOKIE = "solamalai_crm_session";
export const VERIFIED_SESSION_HEADER = "x-solamalai-verified-session";
export const SUPABASE_CACHE_COOKIE = "solamalai_sb_session_cache";

export interface VerifiedSessionPayload {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  branch: string;
  mode?: "supabase" | "preview";
  tokenHash?: string;
  exp: number;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function getSigningSecret(): string {
  const serverSecret =
    process.env.SESSION_SIGNING_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.CRON_SECRET ||
    "solamalai-crm-internal-hmac-key-2026-tn58";
  return `${serverSecret}::${process.env.NEXT_PUBLIC_SUPABASE_URL || "local"}`;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(input: string): Uint8Array {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((input.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

let cachedKeySecret: string | null = null;
let cachedCryptoKey: Promise<CryptoKey> | null = null;

function getHmacKey(): Promise<CryptoKey> {
  const secret = getSigningSecret();
  if (!cachedCryptoKey || cachedKeySecret !== secret) {
    cachedKeySecret = secret;
    cachedCryptoKey = crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign", "verify"]
    );
  }
  return cachedCryptoKey;
}

export async function hashSupabaseCookies(
  cookies: Array<{ name: string; value: string }>
): Promise<string> {
  const sbCookies = cookies
    .filter((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"))
    .sort((a, b) => a.name.localeCompare(b.name));
  if (sbCookies.length === 0) return "";
  const joined = sbCookies.map((c) => `${c.name}=${c.value}`).join(";");
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(joined));
  return toBase64Url(new Uint8Array(digest));
}

export async function signVerifiedSession(
  payload: VerifiedSessionPayload
): Promise<string> {
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const key = await getHmacKey();
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(body));
  return `${body}.${toBase64Url(new Uint8Array(sig))}`;
}

export function decodePreviewSessionPayload(raw?: string): {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  branch: string;
} | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decoder.decode(fromBase64Url(raw)));
    if (
      parsed &&
      typeof parsed.id === "string" &&
      typeof parsed.email === "string" &&
      typeof parsed.fullName === "string" &&
      (parsed.role === "owner" || parsed.role === "admin" || parsed.role === "manager")
    ) {
      return {
        id: parsed.id,
        email: parsed.email,
        fullName: parsed.fullName,
        role: parsed.role,
        branch: parsed.branch || "Madurai Main (TN 58)",
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function verifySignedSession(
  token: string | undefined | null
): Promise<VerifiedSessionPayload | null> {
  if (!token) return null;
  const dot = token.indexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!body || !sig) return null;

  try {
    const key = await getHmacKey();
    const sigBytes = fromBase64Url(sig);
    const sigCopy = new Uint8Array(sigBytes.length);
    sigCopy.set(sigBytes);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigCopy.buffer,
      encoder.encode(body)
    );
    if (!valid) return null;

    const parsed = JSON.parse(decoder.decode(fromBase64Url(body))) as VerifiedSessionPayload;
    if (
      !parsed ||
      typeof parsed.id !== "string" ||
      typeof parsed.email !== "string" ||
      typeof parsed.fullName !== "string" ||
      (parsed.role !== "owner" && parsed.role !== "admin" && parsed.role !== "manager") ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
