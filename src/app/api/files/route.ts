import fs from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { getDataDir } from "@/lib/data/paths";
import { downloadRemoteMedia, isRemoteStoreEnabled } from "@/lib/data/remote-store";

const MIME_MAP: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
};

export async function GET(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const uploadRoot = path.resolve(getDataDir(), "uploads");
  const relPath = request.nextUrl.searchParams.get("path") || "";
  const resolved = path.resolve(uploadRoot, relPath);
  if (!resolved.startsWith(uploadRoot + path.sep)) {
    return NextResponse.json({ error: "Invalid file path" }, { status: 400 });
  }

  const ext = path.extname(resolved).toLowerCase();
  const contentType = MIME_MAP[ext] || "application/octet-stream";

  try {
    const buffer = await fs.readFile(resolved);
    return new NextResponse(buffer, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    if (isRemoteStoreEnabled()) {
      const cleanRel = relPath.replace(/\\/g, "/").replace(/^\/+/, "");
      const remoteBuf = await downloadRemoteMedia(cleanRel);
      if (remoteBuf) {
        return new NextResponse(new Uint8Array(remoteBuf), {
          headers: {
            "Content-Type": contentType,
            "Cache-Control": "private, max-age=3600",
          },
        });
      }
    }
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
