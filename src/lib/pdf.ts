import { jsPDF } from "jspdf";
import { FeePayment, PayrollRecord } from "@/types/crm";
import { formatDateDisplay, formatMobileDisplay } from "@/lib/format";

function formatPdfINR(amount: number): string {
  const num = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rs. ${num.toLocaleString("en-IN")}`;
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
  doc.setFillColor(211, 243, 217);
  doc.rect(left, y - 18, 499, 32, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(11, 74, 29);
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

export async function downloadFeeReceiptPdf(
  payment: FeePayment,
  courseName: string,
  balanceRemaining: number
) {
  const doc = new jsPDF({ unit: "pt", format: "a5" }); // 420 x 595 pt
  const pageWidth = 420;
  const margin = 28;
  const contentWidth = pageWidth - margin * 2; // 364 pt
  const rightEdge = pageWidth - margin; // 392 pt

  const logoDataUrl = await loadLogoDataUrl();

  // Outer receipt border frame
  doc.setDrawColor(213, 220, 232);
  doc.setLineWidth(0.75);
  doc.roundedRect(14, 14, pageWidth - 28, 567, 6, 6, "S");

  // Top crimson ribbon + Royal Navy header
  doc.setFillColor(185, 28, 43); // #B91C2B
  doc.rect(14, 14, pageWidth - 28, 4, "F");

  doc.setFillColor(11, 46, 89); // #0B2E59
  doc.rect(14, 18, pageWidth - 28, 72, "F");

  if (logoDataUrl) {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(margin, 29, 134, 46, 4, 4, "F");
    doc.addImage(logoDataUrl, "PNG", margin + 6, 36, 122, 32);
  } else {
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text("SOLAMALAI DRIVING SCHOOL", margin, 48);
  }

  // Right-aligned header details
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(rightEdge - 134, 28, 134, 19, 9, 9, "F");
  doc.setTextColor(11, 46, 89);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("OFFICIAL FEE RECEIPT", rightEdge - 67, 40.5, { align: "center" });

  doc.setTextColor(226, 232, 240);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text("Madurai Main · RTO TN 58", rightEdge, 60, { align: "right" });
  doc.text("Helpline: +91 94430 11200", rightEdge, 72, { align: "right" });

  // Metadata card (Receipt No, Payment Date, Payment Status Pill)
  let y = 108;
  doc.setFillColor(244, 247, 252);
  doc.setDrawColor(213, 220, 232);
  doc.roundedRect(margin, y, contentWidth, 48, 5, 5, "FD");

  doc.setTextColor(100, 116, 139);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text("RECEIPT NUMBER", margin + 12, y + 16);
  doc.text("PAYMENT DATE", margin + 165, y + 16);
  doc.text("FEE STATUS", rightEdge - 12, y + 16, { align: "right" });

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(payment.receiptNumber, margin + 12, y + 34);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(formatDateDisplay(payment.paymentDate), margin + 165, y + 34);

  const isPaidFull = balanceRemaining <= 0;
  doc.setFillColor(isPaidFull ? 220 : 254, isPaidFull ? 252 : 243, isPaidFull ? 231 : 199);
  doc.roundedRect(rightEdge - 84, y + 22, 72, 16, 8, 8, "F");
  doc.setTextColor(isPaidFull ? 22 : 146, isPaidFull ? 101 : 64, isPaidFull ? 52 : 14);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text(isPaidFull ? "FULLY PAID" : "PARTIAL PAID", rightEdge - 48, y + 32.5, {
    align: "center",
  });

  // Student & Course Details 2-column Card
  y += 64;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(213, 220, 232);
  doc.roundedRect(margin, y, contentWidth, 84, 5, 5, "FD");

  // Middle vertical divider inside student card
  doc.line(margin + contentWidth / 2, y + 10, margin + contentWidth / 2, y + 74);

  const col1X = margin + 12;
  const col2X = margin + contentWidth / 2 + 12;

  doc.setTextColor(100, 116, 139);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text("STUDENT NAME", col1X, y + 17);
  doc.text("REGISTER NO.", col1X, y + 51);
  doc.text("COURSE PACKAGE", col2X, y + 17);
  doc.text("PAYMENT MODE", col2X, y + 51);

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text(payment.studentName.slice(0, 26), col1X, y + 32);
  doc.text(courseName.slice(0, 24), col2X, y + 32);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(formatMobileDisplay(payment.registerNumber), col1X, y + 66);
  doc.text(payment.paymentMode, col2X, y + 66);

  // Payment Breakdown Table
  y += 102;
  doc.setFillColor(11, 46, 89);
  doc.rect(margin, y, contentWidth, 24, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("DESCRIPTION", margin + 12, y + 15);
  doc.text("REFERENCE", margin + 188, y + 15);
  doc.text("AMOUNT", rightEdge - 12, y + 15, { align: "right" });

  // Item row
  y += 24;
  doc.setFillColor(249, 250, 252);
  doc.setDrawColor(213, 220, 232);
  doc.rect(margin, y, contentWidth, 34, "FD");
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text(`Course Fee - ${courseName}`, margin + 12, y + 20);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text((payment.referenceNumber || "-").slice(0, 18), margin + 188, y + 20);
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(formatPdfINR(payment.amount), rightEdge - 12, y + 20, { align: "right" });

  // Remarks row
  y += 34;
  doc.setFillColor(255, 255, 255);
  doc.rect(margin, y, contentWidth, 28, "FD");
  doc.setTextColor(100, 116, 139);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("Remarks:", margin + 12, y + 17);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(51, 65, 85);
  doc.setFontSize(8.5);
  doc.text((payment.remarks || "Admission / Tuition Fee Payment").slice(0, 56), margin + 56, y + 17);

  // Totals Highlight Cards (Amount Paid + Remaining Balance)
  y += 44;
  const halfBoxW = (contentWidth - 10) / 2;

  // Paid Card
  doc.setFillColor(236, 253, 245); // #ECFDF5
  doc.setDrawColor(16, 185, 129); // #10B981
  doc.roundedRect(margin, y, halfBoxW, 50, 5, 5, "FD");
  doc.setTextColor(6, 95, 70);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("AMOUNT PAID", margin + 12, y + 17);
  doc.setFontSize(14);
  doc.text(formatPdfINR(payment.amount), margin + 12, y + 38);

  // Balance Card
  const balX = margin + halfBoxW + 10;
  if (isPaidFull) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(balX, y, halfBoxW, 50, 5, 5, "FD");
    doc.setTextColor(71, 85, 105);
  } else {
    doc.setFillColor(255, 251, 235);
    doc.setDrawColor(245, 158, 11);
    doc.roundedRect(balX, y, halfBoxW, 50, 5, 5, "FD");
    doc.setTextColor(146, 64, 14);
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("REMAINING BALANCE", balX + 12, y + 17);
  doc.setFontSize(14);
  doc.text(formatPdfINR(balanceRemaining), balX + 12, y + 38);

  // Bottom Footer & Signature Section
  const footerTop = 486;
  doc.setDrawColor(213, 220, 232);
  doc.line(margin, footerTop, rightEdge, footerTop);

  doc.setTextColor(71, 85, 105);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(`Recorded by: ${payment.recordedBy}`, margin, footerTop + 18);
  doc.text("Bypass Road, Madurai Main, TN 625010", margin, footerTop + 31);
  doc.text("Thank you for learning with Solamalai Driving School.", margin, footerTop + 44);

  // Signature line on right
  doc.setDrawColor(148, 163, 184);
  doc.line(rightEdge - 118, footerTop + 34, rightEdge, footerTop + 34);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text("Authorised Signatory", rightEdge - 59, footerTop + 46, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.text(
    "This is a computer-generated official fee receipt.",
    pageWidth / 2,
    562,
    { align: "center" }
  );

  doc.save(`${payment.receiptNumber}.pdf`);
}
