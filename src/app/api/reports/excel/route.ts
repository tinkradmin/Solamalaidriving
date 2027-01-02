import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { requireApiPermission } from "@/lib/auth/session";
import { readDb } from "@/lib/data/store";
import { todayIsoDate } from "@/lib/format";
import {
  addFieldGuideSheet,
  addStudentRegisterSheet,
  StudentTrackerExportRow,
} from "@/lib/export/student-tracker-workbook";

const TEAL_PRIMARY = "FF01677C";
const TABLE_BORDER_COLOR = "FFCEE6EF";
const ZEBRA_ALT_BG = "FFF5F9FC";
const BODY_TEXT_COLOR = "FF161C1E";

function appendStyledSheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  rows: Array<Record<string, string | number>>
) {
  const ws = wb.addWorksheet(sheetName.slice(0, 31), {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  const data =
    rows.length > 0 ? rows : [{ Info: "No records found in selected date range" }];
  const keys = Object.keys(data[0] || {});

  keys.forEach((k, idx) => {
    const maxLen = Math.max(
      k.length,
      ...data.map((r) => String(r[k] ?? "").length)
    );
    ws.getColumn(idx + 1).width = Math.min(Math.max(maxLen + 4, 14), 44);
  });

  const headerRow = ws.getRow(1);
  headerRow.height = 24;
  keys.forEach((k, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = k;
    cell.font = {
      name: "Roboto",
      size: 10,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: TEAL_PRIMARY },
    };
    cell.border = {
      top: { style: "thin", color: { argb: TABLE_BORDER_COLOR } },
      left: { style: "thin", color: { argb: TABLE_BORDER_COLOR } },
      bottom: { style: "thin", color: { argb: TABLE_BORDER_COLOR } },
      right: { style: "thin", color: { argb: TABLE_BORDER_COLOR } },
    };
    cell.alignment = { vertical: "middle", horizontal: "left" };
  });

  data.forEach((record, rIdx) => {
    const row = ws.getRow(rIdx + 2);
    row.height = 20;
    const isAlt = rIdx % 2 === 1;
    keys.forEach((k, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = record[k] ?? "";
      cell.font = { name: "Roboto", size: 10, color: { argb: BODY_TEXT_COLOR } };
      if (isAlt) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: ZEBRA_ALT_BG },
        };
      }
      cell.border = {
        top: { style: "thin", color: { argb: TABLE_BORDER_COLOR } },
        left: { style: "thin", color: { argb: TABLE_BORDER_COLOR } },
        bottom: { style: "thin", color: { argb: TABLE_BORDER_COLOR } },
        right: { style: "thin", color: { argb: TABLE_BORDER_COLOR } },
      };
      cell.alignment = { vertical: "middle", horizontal: "left" };
    });
  });
}

function inDateRange(dateStr: string | undefined, from: string, to: string): boolean {
  if (!dateStr) return true;
  const d = dateStr.slice(0, 10);
  if (from && d < from) return false;
  if (to && d > to) return false;
  return true;
}

export async function GET(request: NextRequest) {
  const auth = await requireApiPermission("dashboard:manager");
  if (!auth.ok) return auth.response;

  const db = await readDb();
  const today = todayIsoDate();
  const from = request.nextUrl.searchParams.get("from")?.trim() || "";
  const to = request.nextUrl.searchParams.get("to")?.trim() || "";
  const scope = request.nextUrl.searchParams.get("scope") || "all";
  const isAdmin =
    auth.user.role === "admin" ||
    auth.user.role === "manager" ||
    auth.user.role === "owner";

  const wb = new ExcelJS.Workbook();
  wb.creator = "Solamalai Driving School CRM";
  wb.created = new Date();

  const filteredEnquiries = db.enquiries.filter((e) =>
    inDateRange(e.enquiryDate, from, to)
  );
  const filteredAdmissions = db.admissions.filter((a) =>
    inDateRange(a.admissionDate, from, to)
  );
  const filteredPayments = db.feePayments.filter((p) =>
    inDateRange(p.paymentDate, from, to)
  );
  const filteredBookings = db.classBookings.filter((b) =>
    inDateRange(b.bookingDate, from, to)
  );
  const filteredVehicleLogs = db.vehicleLogs.filter((l) =>
    inDateRange(l.logDate, from, to)
  );
  const filteredAttendance = db.attendance.filter((a) =>
    inDateRange(a.attendanceDate, from, to)
  );
  const filteredFinance = db.incomeExpenses.filter((f) =>
    inDateRange(f.transactionDate, from, to)
  );

  const studentTrackerRows: StudentTrackerExportRow[] = filteredAdmissions.map((adm) => {
    const stu = db.students.find((s) => s.id === adm.studentId);
    const prog = db.courseProgress.find((p) => p.studentId === adm.studentId);
    const latestPayment =
      db.feePayments.find((p) => p.admissionId === adm.id) ||
      db.feePayments.find((p) => p.studentId === adm.studentId);
    const status: StudentTrackerExportRow["status"] =
      stu?.status ||
      (adm.status === "Completed"
        ? "Completed"
        : adm.status === "Cancelled"
        ? "Inactive"
        : "Active");

    return {
      studentName: stu?.fullName || "",
      mobile: stu?.mobile || stu?.registerNumber || "",
      course: adm.courseName,
      admissionDate: adm.admissionDate,
      address: stu?.address || "",
      email: stu?.email || "",
      courseFee: adm.courseFee,
      discount: adm.discount,
      amountPaid: adm.amountPaid,
      paymentMode: latestPayment?.paymentMode || (adm.amountPaid > 0 ? "Cash" : ""),
      status,
      theoryCompleted: prog?.theoryCompleted ?? 0,
      simulatorCompleted: prog?.simulatorCompleted ?? 0,
      onroadCompleted: prog?.onroadCompleted ?? 0,
      llrStatus: prog?.llrStatus || "Not Applied",
      llrNumber: prog?.llrNumber || "",
      llrExpiryDate: prog?.llrExpiryDate || "",
      dlStatus: prog?.dlStatus || "Not Eligible",
      dlScheduledDate: prog?.dlScheduledDate || "",
      dlNumber: prog?.dlNumber || "",
      notes: adm.notes || stu?.notes || "",
    };
  });

  const totalFeeCollected = filteredPayments.reduce((s, p) => s + p.amount, 0);
  const totalFeePending = filteredAdmissions.reduce((s, a) => s + a.balance, 0);
  const totalVehicleKm = filteredVehicleLogs.reduce((s, l) => s + l.distanceKm, 0);
  const totalIncome = filteredFinance
    .filter((i) => i.transactionType === "income")
    .reduce((s, i) => s + i.amount, 0);
  const totalExpense = filteredFinance
    .filter((i) => i.transactionType === "expense")
    .reduce((s, i) => s + i.amount, 0);

  if (scope === "all") {
    const summaryRows: Array<Record<string, string | number>> = [
      { Metric: "School", Value: `${db.schoolSettings.schoolName} (${db.schoolSettings.branchName})` },
      { Metric: "From Date", Value: from || "Beginning" },
      { Metric: "End Date", Value: to || "All dates" },
      { Metric: "Generated Date", Value: today },
      { Metric: "Generated By", Value: `${auth.user.fullName} (${auth.user.role})` },
      { Metric: "Admissions in Range", Value: filteredAdmissions.length },
      { Metric: "Fee Payments Collected (INR)", Value: totalFeeCollected },
      { Metric: "Pending Balance on Listed Admissions (INR)", Value: totalFeePending },
      { Metric: "Classes Scheduled / Completed in Range", Value: filteredBookings.length },
      { Metric: "Completed Classes in Range", Value: filteredBookings.filter((b) => b.status === "Completed").length },
      { Metric: "Total Vehicles", Value: db.vehicles.length },
      { Metric: "Vehicle Distance Logged in Range (km)", Value: totalVehicleKm },
      { Metric: "Active Tutors", Value: db.staff.filter((s) => s.status === "Active").length },
    ];

    if (isAdmin) {
      summaryRows.push(
        { Metric: "Enquiries in Range", Value: filteredEnquiries.length },
        { Metric: "Converted Enquiries in Range", Value: filteredEnquiries.filter((e) => e.status === "Converted").length },
        { Metric: "Income in Range (INR)", Value: totalIncome },
        { Metric: "Expenses in Range (INR)", Value: totalExpense },
        { Metric: "Net Balance in Range (INR)", Value: totalIncome - totalExpense }
      );
    }

    appendStyledSheet(wb, "Summary", summaryRows);
  }

  if (scope === "student_tracker" || scope === "all" || scope === "admissions") {
    addStudentRegisterSheet(wb, studentTrackerRows, {
      title: "Driving School Student Tracker",
      blankFormulaRows: 25,
    });
  }

  if (isAdmin && (scope === "all" || scope === "enquiries")) {
    appendStyledSheet(
      wb,
      "Enquiries",
      filteredEnquiries.map((e) => ({
        Name: e.prospectName,
        "Phone Number": e.mobile,
        Email: e.email || "",
        "Source Of Inquiry": e.source,
        Address: e.address || "",
        "Inquiry For": e.inquiryFor || "",
        "Inquiry Package": e.courseInterest,
        "Inquiry Type": e.inquiryType || "",
        "Follow Date": e.followUpDate || "",
        "Enquiry Date": e.enquiryDate,
        Status: e.status,
        "Assigned To": e.assignedTo,
        Remarks: e.notes,
      }))
    );
  }

  if (scope === "all" || scope === "admissions") {
    appendStyledSheet(
      wb,
      "Fee Payments",
      filteredPayments.map((p) => ({
        "Receipt No": p.receiptNumber,
        "Payment Date": p.paymentDate,
        "Student Name": p.studentName,
        "Register No": p.registerNumber,
        "Amount (INR)": p.amount,
        Mode: p.paymentMode,
        Reference: p.referenceNumber,
        "Recorded By": p.recordedBy,
        Remarks: p.remarks,
      }))
    );
  }

  if (scope === "all" || scope === "classes") {
    appendStyledSheet(
      wb,
      "Classes & Bookings",
      filteredBookings.map((b) => ({
        Date: b.bookingDate,
        "Time Slot": b.timeSlot,
        "Student Name": b.studentName,
        "Register No": b.registerNumber,
        "Class Type": b.classType,
        Session: `${b.sessionNumber}/${b.totalSessionsForType}`,
        Tutor: b.tutorName,
        "Vehicle / Room": b.vehicleLabel,
        Status: b.status,
        Remarks: b.remarks,
      }))
    );

    appendStyledSheet(
      wb,
      "Course Progress & LLR_DL",
      db.courseProgress.map((p) => ({
        "Student Name": p.studentName,
        "Register No": p.registerNumber,
        Course: p.courseName,
        "Theory Completed": `${p.theoryCompleted}/${p.theoryRequired}`,
        "Simulator Completed": `${p.simulatorCompleted}/${p.simulatorRequired}`,
        "On-road Completed": `${p.onroadCompleted}/${p.onroadRequired}`,
        "LLR Status": p.llrStatus,
        "LLR Number": p.llrNumber,
        "LLR Expiring Date": p.llrExpiryDate || "",
        "DL Status": p.dlStatus,
        "DL Scheduled Date": p.dlScheduledDate || "",
        "DL Number": p.dlNumber,
      }))
    );
  }

  if (scope === "all" || scope === "vehicles") {
    appendStyledSheet(
      wb,
      "Vehicles",
      db.vehicles.map((v) => ({
        "Registration No": v.registrationNumber,
        Model: v.model,
        Type: v.vehicleType,
        "Assigned Tutor": v.assignedTutorName,
        "Current Odometer (km)": v.currentOdometer,
        Status: v.status,
        "RC Book Uploaded": v.rcBookUrl ? "Yes" : "No",
        "Photo Uploaded": v.photoUrl ? "Yes" : "No",
      }))
    );

    appendStyledSheet(
      wb,
      "Vehicle Running Logs",
      filteredVehicleLogs.map((l) => ({
        Date: l.logDate,
        Vehicle: l.registrationNumber,
        Model: l.model,
        Tutor: l.driverName,
        "Start Odometer": l.startOdometer,
        "End Odometer": l.endOdometer,
        "Distance (km)": l.distanceKm,
        Purpose: l.purpose,
        Remarks: l.remarks,
      }))
    );
  }

  if (scope === "all" || scope === "tutors") {
    appendStyledSheet(
      wb,
      "Tutors",
      db.staff
        .filter((s) => s.status === "Active")
        .map((t) => ({
          "Tutor Name": t.fullName,
          Role: t.designation,
          Mobile: t.mobile,
          "Driving License No": t.drivingLicenseNumber || "",
          "DL Photo Uploaded": t.drivingLicensePhotoUrl ? "Yes" : "No",
          "Tutor Photo Uploaded": t.photoUrl ? "Yes" : "No",
        }))
    );

    appendStyledSheet(
      wb,
      "Tutor Attendance",
      filteredAttendance.map((a) => ({
        Date: a.attendanceDate,
        "Tutor Name": a.staffName,
        Role: a.designation,
        Status: a.status,
        "Check In": a.checkIn,
        Remarks: a.remarks,
      }))
    );
  }

  if (isAdmin && (scope === "all" || scope === "finance")) {
    appendStyledSheet(
      wb,
      "Income & Expenses",
      filteredFinance.map((f) => ({
        Date: f.transactionDate,
        Type: f.transactionType,
        Category: f.category,
        Description: f.description,
        "Amount (INR)": f.amount,
        Mode: f.paymentMode,
        Reference: f.referenceNumber,
        "Recorded By": f.createdBy,
      }))
    );
  }

  if (scope === "student_tracker" || scope === "all" || scope === "admissions") {
    addFieldGuideSheet(wb);
  }

  const arrayBuffer = await wb.xlsx.writeBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const rangeTag = from || to ? `${from || "start"}_to_${to || "end"}` : today;
  const filename =
    scope === "student_tracker"
      ? `Driving_School_Student_Tracker_${rangeTag}.xlsx`
      : `Solamalai_CRM_Report_${rangeTag}.xlsx`;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
