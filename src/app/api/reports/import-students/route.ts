import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireApiPermission } from "@/lib/auth/session";
import { importStudentsBatch } from "@/lib/data/store";
import {
  buildStudentTemplateWorkbook,
  parseStudentWorkbook,
} from "@/lib/import/student-excel";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_ROWS = 1000;

export async function GET() {
  const auth = await requireApiPermission("dashboard:manager");
  if (!auth.ok) return auth.response;

  const buffer = await buildStudentTemplateWorkbook();
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        'attachment; filename="Solamalai_Student_Import_Template.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiPermission("dashboard:manager");
  if (!auth.ok) return auth.response;

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const allowSharedFamilyNumber =
      String(formData.get("allowSharedFamilyNumber") || "") === "true";

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please select an Excel (.xlsx / .xls / .csv) file to upload." },
        { status: 400 }
      );
    }

    const lowerName = file.name.toLowerCase();
    if (
      !lowerName.endsWith(".xlsx") &&
      !lowerName.endsWith(".xls") &&
      !lowerName.endsWith(".csv")
    ) {
      return NextResponse.json(
        { error: "Unsupported file format. Please upload .xlsx, .xls, or .csv." },
        { status: 400 }
      );
    }

    if (file.size === 0) {
      return NextResponse.json(
        { error: "The uploaded file is empty." },
        { status: 400 }
      );
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "File exceeds 5 MB limit." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const parsed = parseStudentWorkbook(buffer);

    if (parsed.rows.length > MAX_IMPORT_ROWS) {
      return NextResponse.json(
        {
          error: `Upload contains ${parsed.rows.length} rows. Please split into batches of up to ${MAX_IMPORT_ROWS} rows.`,
        },
        { status: 400 }
      );
    }

    if (parsed.rows.length === 0) {
      return NextResponse.json(
        {
          error:
            parsed.errors[0]?.reason ||
            "No valid student rows found in the uploaded Excel file.",
          importedCount: 0,
          skippedCount: 0,
          errorCount: parsed.errors.length,
          errors: parsed.errors,
          skipped: [],
          importedStudents: [],
          admissions: [],
          payments: [],
        },
        { status: 400 }
      );
    }

    const batchResult = await importStudentsBatch({
      rows: parsed.rows,
      allowSharedFamilyNumber,
      actorName: auth.user.fullName,
      actorRole: auth.user.role,
    });

    if (batchResult.importedCount > 0) {
      revalidatePath("/reports");
      revalidatePath("/admissions");
      revalidatePath("/tracking");
      revalidatePath("/dashboard");
      revalidatePath("/manager");
      revalidatePath("/finance");
    }

    return NextResponse.json({
      importedCount: batchResult.importedCount,
      skippedCount: batchResult.skipped.length,
      errorCount: parsed.errors.length,
      errors: parsed.errors,
      skipped: batchResult.skipped,
      importedStudents: batchResult.importedStudents,
      admissions: batchResult.admissions,
      payments: batchResult.payments,
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to parse or import Excel file. Please verify the file format." },
      { status: 500 }
    );
  }
}
