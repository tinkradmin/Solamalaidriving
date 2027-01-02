import { jsPDF } from "jspdf";
import {
  Admission,
  ClassBooking,
  CourseProgress,
  FeePayment,
  PayrollRecord,
  SchoolSettings,
} from "@/types/crm";
import { formatDateDisplay, formatMobileDisplay } from "@/lib/format";

function formatAmountNumber(amount: number): string {
  const num = Number.isFinite(amount) ? Math.round(amount) : 0;
  return num.toLocaleString("en-IN");
}

function formatPdfINR(amount: number): string {
  return `Rs. ${formatAmountNumber(amount)}`;
}

const NAVY = { r: 11, g: 46, b: 89 }; // #0B2E59 single-color design
const NAVY_DARK = { r: 15, g: 31, b: 56 };
const NAVY_MUTED = { r: 74, g: 98, b: 130 };
const NAVY_TINT = { r: 243, g: 246, b: 251 };
const NAVY_BORDER = { r: 192, g: 205, b: 224 };

function renderRupeePng(hexColor: string, bold: boolean): string | null {
  if (typeof document === "undefined") return null;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 72;
    canvas.height = 96;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = hexColor;
    ctx.font = `${bold ? "700" : "500"} 74px "Segoe UI", "Roboto", Arial, sans-serif`;
    ctx.textBaseline = "alphabetic";
    ctx.fillText("₹", 8, 76);
    return canvas.toDataURL("image/png");
  } catch {
    return null;
  }
}

function drawRupeeVector(
  doc: jsPDF,
  x: number,
  baselineY: number,
  fontSize: number
) {
  const h = fontSize * 0.68;
  const w = fontSize * 0.44;
  const topY = baselineY - h;
  doc.setLineWidth(Math.max(0.6, fontSize * 0.08));
  doc.line(x, topY, x + w, topY);
  doc.line(x, topY + h * 0.3, x + w, topY + h * 0.3);
  doc.line(x + w * 0.55, topY, x + w * 0.55, topY + h * 0.55);
  doc.line(x, topY + h * 0.55, x + w * 0.55, topY + h * 0.55);
  doc.line(x + w * 0.08, topY + h * 0.55, x + w * 0.78, baselineY);
}

function drawRupeeAmount(
  doc: jsPDF,
  amount: number,
  x: number,
  y: number,
  options: {
    fontSize: number;
    bold?: boolean;
    align?: "left" | "right";
    rupeePng?: string | null;
    color?: { r: number; g: number; b: number };
  }
) {
  const {
    fontSize,
    bold = false,
    align = "right",
    rupeePng,
    color = NAVY_DARK,
  } = options;
  const numText = formatAmountNumber(amount);
  doc.setFont("helvetica", bold ? "bold" : "normal");
  doc.setFontSize(fontSize);
  doc.setTextColor(color.r, color.g, color.b);

  const numWidth = doc.getTextWidth(numText);
  const iconH = fontSize * 0.92;
  const iconW = iconH * 0.75;
  const gap = fontSize * 0.06;

  if (align === "right") {
    doc.text(numText, x, y, { align: "right" });
    const symX = x - numWidth - gap - iconW;
    const symY = y - fontSize * 0.74;
    if (rupeePng) {
      doc.addImage(rupeePng, "PNG", symX, symY, iconW, iconH);
    } else {
      doc.setDrawColor(color.r, color.g, color.b);
      drawRupeeVector(doc, symX + 1, y, fontSize);
    }
  } else {
    const symX = x;
    const symY = y - fontSize * 0.74;
    if (rupeePng) {
      doc.addImage(rupeePng, "PNG", symX, symY, iconW, iconH);
    } else {
      doc.setDrawColor(color.r, color.g, color.b);
      drawRupeeVector(doc, symX + 1, y, fontSize);
    }
    doc.text(numText, x + iconW + gap, y);
  }
}

async function loadLogoDataUrl(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  try {
    const res = await fetch("/logo-sidebar.png");
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () =>
        resolve(typeof reader.result === "string" ? reader.result : "");
      reader.onerror = () => reject(new Error("logo read failed"));
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export function downloadPayslipPdf(record: PayrollRecord) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const left = 48;
  let y = 56;

  doc.setFillColor(11, 46, 89); // Royal Navy #0B2E59
  doc.rect(0, 0, 595, 88, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("SOLAMALAI DRIVING SCHOOL", left, 42);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("Madurai Main (TN 58) · Monthly Staff Payslip", left, 62);

  y = 122;
  doc.setTextColor(21, 25, 34);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(`Payslip Period: ${record.periodMonth}`, left, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Status: ${record.status}`, 430, y);

  y += 28;
  doc.setDrawColor(213, 220, 232);
  doc.line(left, y, 547, y);

  y += 24;
  doc.setFontSize(11);
  doc.text(`Employee Name: ${record.staffName}`, left, y);
  doc.text(`Designation: ${record.designation}`, 310, y);
  y += 20;
  doc.text(
    `Attendance: ${record.presentDays} / ${record.workingDays} working days`,
    left,
    y
  );

  y += 30;
  doc.setFillColor(238, 241, 247);
  doc.rect(left, y - 16, 499, 26, "F");
  doc.setFont("helvetica", "bold");
  doc.text("Salary Component", left + 10, y);
  doc.text("Amount", 460, y);

  const rows: Array<[string, string]> = [
    ["Monthly Base Salary", formatPdfINR(record.baseSalary)],
    [
      "Attendance-Adjusted Basic",
      formatPdfINR(Math.round((record.baseSalary * record.presentDays) / record.workingDays)),
    ],
    ["Incentives / Allowance (+)", formatPdfINR(record.incentives)],
    ["Deductions (-)", formatPdfINR(record.deductions)],
    ["Salary Advances (-)", formatPdfINR(record.advances)],
  ];

  doc.setFont("helvetica", "normal");
  rows.forEach(([label, val]) => {
    y += 26;
    doc.text(label, left + 10, y);
    doc.text(val, 460, y);
    doc.line(left, y + 8, 547, y + 8);
  });

  y += 36;
  doc.setFillColor(243, 246, 251);
  doc.rect(left, y - 18, 499, 32, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(11, 46, 89);
  doc.text("NET PAYABLE", left + 10, y + 2);
  doc.text(formatPdfINR(record.netPayable), 460, y + 2);

  y += 60;
  doc.setTextColor(66, 73, 87);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(
    `Generated from Solamalai Driving School CRM${record.approvedBy ? ` · Approved by ${record.approvedBy}` : ""}`,
    left,
    y
  );

  doc.save(`Payslip_${record.staffName.replace(/\s+/g, "_")}_${record.periodMonth}.pdf`);
}

export interface FeeReceiptOptions {
  payment: FeePayment;
  admission: Admission;
  progress?: CourseProgress;
  bookings?: ClassBooking[];
  schoolSettings?: SchoolSettings;
}

export async function downloadFeeReceiptPdf(input: FeeReceiptOptions) {
  const { payment, admission, progress, bookings = [], schoolSettings } = input;

  const doc = new jsPDF({ unit: "pt", format: "a5" }); // 420 x 595 pt
  const pageWidth = 420;
  const margin = 24;
  const contentWidth = pageWidth - margin * 2; // 372 pt
  const rightEdge = pageWidth - margin; // 396 pt

  const [logoDataUrl] = await Promise.all([loadLogoDataUrl()]);
  const rupeeBoldNavy = renderRupeePng("#0B2E59", true);
  const rupeeNormalNavy = renderRupeePng("#0F1F38", false);
  const rupeeWhite = renderRupeePng("#FFFFFF", true);

  const schoolName = (schoolSettings?.schoolName || "Solamalai Driving School").toUpperCase();
  const branchLine = `${schoolSettings?.branchName || "Madurai Main"} · RTO ${schoolSettings?.rtoCode || "TN 58"}`;
  const contactPhone = schoolSettings?.phone || "+91 94430 11200";
  const schoolAddress =
    schoolSettings?.address || "Bypass Road, Madurai Main, Tamil Nadu 625010";

  // Single-color Royal Navy outer border frame
  doc.setDrawColor(NAVY.r, NAVY.g, NAVY.b);
  doc.setLineWidth(1);
  doc.roundedRect(12, 12, pageWidth - 24, 571, 6, 6, "S");

  // Single-color Royal Navy Header Banner
  doc.setFillColor(NAVY.r, NAVY.g, NAVY.b);
  doc.rect(12, 12, pageWidth - 24, 68, "F");

  if (logoDataUrl) {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(margin, 22, 130, 44, 4, 4, "F");
    // 1104:288 aspect ratio -> 115 x 30 pt
    doc.addImage(logoDataUrl, "PNG", margin + 7.5, 29, 115, 30);
  } else {
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text(schoolName, margin, 42);
  }

  // Right side of Header: Official Fee Receipt pill + branch + contact number
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(rightEdge - 134, 21, 134, 17, 8.5, 8.5, "F");
  doc.setTextColor(NAVY.r, NAVY.g, NAVY.b);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text("OFFICIAL FEE RECEIPT", rightEdge - 67, 32, { align: "center" });

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(branchLine, rightEdge, 50, { align: "right" });
  doc.setFont("helvetica", "bold");
  doc.text(`Ph: ${contactPhone}`, rightEdge, 62, { align: "right" });

  // Receipt Meta Bar (Receipt No, Payment Date, Status)
  let y = 92;
  doc.setFillColor(NAVY_TINT.r, NAVY_TINT.g, NAVY_TINT.b);
  doc.setDrawColor(NAVY_BORDER.r, NAVY_BORDER.g, NAVY_BORDER.b);
  doc.setLineWidth(0.75);
  doc.roundedRect(margin, y, contentWidth, 38, 4, 4, "FD");

  doc.setTextColor(NAVY_MUTED.r, NAVY_MUTED.g, NAVY_MUTED.b);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.text("RECEIPT NO.", margin + 10, y + 13);
  doc.text("PAYMENT DATE", margin + 150, y + 13);
  doc.text("STATUS", rightEdge - 10, y + 13, { align: "right" });

  doc.setTextColor(NAVY.r, NAVY.g, NAVY.b);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(payment.receiptNumber, margin + 10, y + 28);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(formatDateDisplay(payment.paymentDate), margin + 150, y + 28);

  const isPaidFull = admission.balance <= 0;
  doc.setFillColor(NAVY.r, NAVY.g, NAVY.b);
  doc.roundedRect(rightEdge - 82, y + 17, 72, 15, 7.5, 7.5, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.text(isPaidFull ? "FULLY PAID" : "PARTIAL PAID", rightEdge - 46, y + 27, {
    align: "center",
  });

  // Student & Course Details Card (2 Columns)
  y += 46;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(NAVY_BORDER.r, NAVY_BORDER.g, NAVY_BORDER.b);
  doc.roundedRect(margin, y, contentWidth, 64, 4, 4, "FD");
  doc.line(margin + contentWidth / 2, y + 8, margin + contentWidth / 2, y + 56);

  const c1 = margin + 10;
  const c2 = margin + contentWidth / 2 + 10;

  doc.setTextColor(NAVY_MUTED.r, NAVY_MUTED.g, NAVY_MUTED.b);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.text("STUDENT NAME", c1, y + 14);
  doc.text("REGISTER / MOBILE NO.", c1, y + 40);
  doc.text("COURSE PACKAGE", c2, y + 14);
  doc.text("PAYMENT MODE & REF", c2, y + 40);

  doc.setTextColor(NAVY_DARK.r, NAVY_DARK.g, NAVY_DARK.b);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text(payment.studentName.slice(0, 26), c1, y + 26);
  doc.text(admission.courseName.slice(0, 26), c2, y + 26);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(formatMobileDisplay(payment.registerNumber), c1, y + 52);
  const modeRef = payment.referenceNumber
    ? `${payment.paymentMode} (${payment.referenceNumber.slice(0, 14)})`
    : payment.paymentMode;
  doc.text(modeRef.slice(0, 28), c2, y + 52);

  // Class Details Strip (Theory / Simulator / On-Road + Bookings + LLR/DL)
  y += 72;
  doc.setFillColor(NAVY_TINT.r, NAVY_TINT.g, NAVY_TINT.b);
  doc.setDrawColor(NAVY_BORDER.r, NAVY_BORDER.g, NAVY_BORDER.b);
  doc.roundedRect(margin, y, contentWidth, 44, 4, 4, "FD");

  doc.setTextColor(NAVY.r, NAVY.g, NAVY.b);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text("CLASS DETAILS & TRAINING PROGRESS", margin + 10, y + 13);

  const thDone = progress?.theoryCompleted ?? 0;
  const thReq = progress?.theoryRequired ?? 3;
  const simDone = progress?.simulatorCompleted ?? 0;
  const simReq = progress?.simulatorRequired ?? 6;
  const onDone = progress?.onroadCompleted ?? 0;
  const onReq = progress?.onroadRequired ?? 10;
  const totalScheduled = bookings.filter(
    (b) => b.status === "Scheduled" || b.status === "Rescheduled"
  ).length;

  doc.setTextColor(NAVY_DARK.r, NAVY_DARK.g, NAVY_DARK.b);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(
    `Theory: ${thDone}/${thReq}   |   Simulator: ${simDone}/${simReq}   |   On-Road: ${onDone}/${onReq}`,
    margin + 10,
    y + 26
  );
  doc.setTextColor(NAVY_MUTED.r, NAVY_MUTED.g, NAVY_MUTED.b);
  doc.setFontSize(7.5);
  doc.text(
    `Scheduled Slots: ${totalScheduled}   |   LLR: ${progress?.llrStatus || "Not Applied"}   |   DL: ${progress?.dlStatus || "Not Eligible"}`,
    margin + 10,
    y + 37
  );

  // Full Course Fee Breakdown Table
  y += 52;
  doc.setFillColor(NAVY.r, NAVY.g, NAVY.b);
  doc.rect(margin, y, contentWidth, 21, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("COURSE FEE & PAYMENT DETAILS", margin + 10, y + 13.5);
  doc.text("AMOUNT", rightEdge - 10, y + 13.5, { align: "right" });

  const feeRows: Array<{ label: string; amount: number; bold?: boolean }> = [
    { label: `Course Package Fee (${admission.courseName})`, amount: admission.courseFee },
    { label: "Discount Allowed (-)", amount: admission.discount },
    { label: "Net Course Fee Payable", amount: admission.totalPayable, bold: true },
    { label: `Current Receipt Paid (${payment.paymentMode})`, amount: payment.amount, bold: true },
    { label: "Total Fee Paid to Date", amount: admission.amountPaid },
  ];

  y += 21;
  feeRows.forEach((row, idx) => {
    const rowH = 20;
    if (idx % 2 === 1) {
      doc.setFillColor(NAVY_TINT.r, NAVY_TINT.g, NAVY_TINT.b);
    } else {
      doc.setFillColor(255, 255, 255);
    }
    doc.setDrawColor(NAVY_BORDER.r, NAVY_BORDER.g, NAVY_BORDER.b);
    doc.rect(margin, y, contentWidth, rowH, "FD");

    doc.setTextColor(NAVY_DARK.r, NAVY_DARK.g, NAVY_DARK.b);
    doc.setFont("helvetica", row.bold ? "bold" : "normal");
    doc.setFontSize(8.5);
    doc.text(row.label, margin + 10, y + 13);

    drawRupeeAmount(doc, row.amount, rightEdge - 10, y + 13, {
      fontSize: 8.5,
      bold: row.bold,
      align: "right",
      rupeePng: row.bold ? rupeeBoldNavy : rupeeNormalNavy,
      color: row.bold ? NAVY : NAVY_DARK,
    });

    y += rowH;
  });

  // Remarks Strip
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(NAVY_BORDER.r, NAVY_BORDER.g, NAVY_BORDER.b);
  doc.rect(margin, y, contentWidth, 21, "FD");
  doc.setTextColor(NAVY_MUTED.r, NAVY_MUTED.g, NAVY_MUTED.b);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text("Remarks:", margin + 10, y + 13.5);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(NAVY_DARK.r, NAVY_DARK.g, NAVY_DARK.b);
  doc.text(
    (payment.remarks || "Admission / Course Fee Payment").slice(0, 56),
    margin + 52,
    y + 13.5
  );

  // Highlight Summary Boxes (Single-Color Royal Navy Theme)
  y += 29;
  const halfW = (contentWidth - 10) / 2;

  // Box 1: Amount Paid (Solid Navy)
  doc.setFillColor(NAVY.r, NAVY.g, NAVY.b);
  doc.setDrawColor(NAVY.r, NAVY.g, NAVY.b);
  doc.roundedRect(margin, y, halfW, 44, 4, 4, "FD");
  doc.setTextColor(226, 232, 240);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text("THIS RECEIPT AMOUNT PAID", margin + 10, y + 14);
  drawRupeeAmount(doc, payment.amount, margin + 10, y + 34, {
    fontSize: 13,
    bold: true,
    align: "left",
    rupeePng: rupeeWhite,
    color: { r: 255, g: 255, b: 255 },
  });

  // Box 2: Remaining Balance (Tinted Navy Outline)
  const balX = margin + halfW + 10;
  doc.setFillColor(NAVY_TINT.r, NAVY_TINT.g, NAVY_TINT.b);
  doc.setDrawColor(NAVY.r, NAVY.g, NAVY.b);
  doc.roundedRect(balX, y, halfW, 44, 4, 4, "FD");
  doc.setTextColor(NAVY_MUTED.r, NAVY_MUTED.g, NAVY_MUTED.b);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text("REMAINING COURSE BALANCE", balX + 10, y + 14);
  drawRupeeAmount(doc, admission.balance, balX + 10, y + 34, {
    fontSize: 13,
    bold: true,
    align: "left",
    rupeePng: rupeeBoldNavy,
    color: NAVY,
  });

  // Signature Section (Customer Signature + Authorised Signatory)
  const sigY = 508;
  doc.setDrawColor(NAVY_BORDER.r, NAVY_BORDER.g, NAVY_BORDER.b);
  doc.line(margin, 474, rightEdge, 474);

  doc.setTextColor(NAVY_MUTED.r, NAVY_MUTED.g, NAVY_MUTED.b);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.text(`Recorded by: ${payment.recordedBy}`, margin, 486);
  doc.text(`Contact: ${contactPhone}`, rightEdge, 486, { align: "right" });

  // Customer Signature (Left)
  doc.setDrawColor(NAVY.r, NAVY.g, NAVY.b);
  doc.setLineWidth(0.7);
  doc.line(margin, sigY + 18, margin + 125, sigY + 18);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(NAVY.r, NAVY.g, NAVY.b);
  doc.text("Customer Signature", margin + 62.5, sigY + 29, { align: "center" });

  // Authorised Signatory (Right)
  doc.line(rightEdge - 125, sigY + 18, rightEdge, sigY + 18);
  doc.text("Authorised Signatory", rightEdge - 62.5, sigY + 29, { align: "center" });

  // Footer school address & contact line
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(NAVY_MUTED.r, NAVY_MUTED.g, NAVY_MUTED.b);
  doc.text(
    `${schoolSettings?.schoolName || "Solamalai Driving School"} · ${schoolAddress} · ${contactPhone}`,
    pageWidth / 2,
    562,
    { align: "center" }
  );
  doc.text(
    "This is an official computer-generated fee receipt.",
    pageWidth / 2,
    573,
    { align: "center" }
  );

  doc.save(`${payment.receiptNumber}.pdf`);
}
