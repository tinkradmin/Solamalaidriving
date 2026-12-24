import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getFile } from "@/lib/data/storage";
import { requireApiPermission } from "@/lib/auth/session";
import { readDb, updateLicenceTrackingRecord } from "@/lib/data/store";

const trackingSchema = z.object({
  studentId: z.string().min(1),
  llrStatus: z.enum(["Not Applied", "Applied", "LLR Issued"]),
  llrNumber: z.string().optional(),
  llrDate: z.string().optional(),
  llrExpiryDate: z.string().optional(),
  dlStatus: z.enum(["Not Eligible", "Applied", "DL Test Scheduled", "DL Issued"]),
  dlNumber: z.string().optional(),
  dlScheduledDate: z.string().optional(),
  dlDate: z.string().optional(),
  document: z
    .object({
      documentType: z.enum(["llr", "dl"]),
      fileName: z.string().min(1),
      fileType: z.string(),
      base64Content: z.string().optional(),
    })
    .optional(),
});

export async function GET(request: NextRequest) {
  const auth = await requireApiPermission("tracking:read");
  if (!auth.ok) return auth.response;

  const db = await readDb();
  const docId = request.nextUrl.searchParams.get("docId");
  if (docId) {
    const doc = db.documents.find((d) => d.id === docId);
    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }
    try {
      const fileBuffer = await getFile(doc.storagePath);
      return new NextResponse(fileBuffer, {
        headers: {
          "Content-Type": doc.fileType || "application/octet-stream",
          "Content-Disposition": `attachment; filename="${doc.fileName}"`,
        },
      });
    } catch {
      const fallback = `Solamalai Driving School CRM\nDocument: ${doc.fileName}\nType: ${doc.documentType.toUpperCase()}\nUploaded By: ${doc.uploadedBy}\nUploaded At: ${doc.uploadedAt}\n`;
      return new NextResponse(fallback, {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Disposition": `attachment; filename="${doc.fileName}.txt"`,
        },
      });
    }
  }

  return NextResponse.json({
    courseProgress: db.courseProgress,
    documents: db.documents,
  });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireApiPermission("tracking:write");
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = trackingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid licence update" },
        { status: 400 }
      );
    }

    const res = await updateLicenceTrackingRecord({
      ...parsed.data,
      actorName: auth.user.fullName,
      actorRole: auth.user.role,
    });

    if (!res) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }

    return NextResponse.json(res);
  } catch {
    return NextResponse.json(
      { error: "Failed to update LLR / DL status" },
      { status: 500 }
    );
  }
}
