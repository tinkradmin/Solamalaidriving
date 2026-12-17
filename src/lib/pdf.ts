import { jsPDF } from "jspdf";
import { FeePayment, PayrollRecord } from "@/types/crm";
import { formatDateDisplay, formatINR, formatMobileDisplay } from "@/lib/format";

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
    ["Monthly Base Salary", formatINR(record.baseSalary)],
    [
      "Attendance-Adjusted Basic",
      formatINR(Math.round((record.baseSalary * record.presentDays) / record.workingDays)),
    ],
    ["Incentives / Allowance (+)", formatINR(record.incentives)],
    ["Deductions (-)", formatINR(record.deductions)],
    ["Salary Advances (-)", formatINR(record.advances)],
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
  doc.text(formatINR(record.netPayable), 460, y + 2);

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

export function downloadFeeReceiptPdf(
  payment: FeePayment,
  courseName: string,
  balanceRemaining: number
) {
  const doc = new jsPDF({ unit: "pt", format: "a5" });
  const left = 36;
  let y = 44;

  doc.setFillColor(11, 46, 89);
  doc.rect(0, 0, 420, 72, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text("SOLAMALAI DRIVING SCHOOL", left, 34);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("Madurai Main (TN 58) · Official Fee Receipt", left, 52);

  y = 104;
  doc.setTextColor(21, 25, 34);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(`Receipt No: ${payment.receiptNumber}`, left, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Date: ${formatDateDisplay(payment.paymentDate)}`, 270, y);

  y += 28;
  const details: Array<[string, string]> = [
    ["Student Name", payment.studentName],
    ["Register No.", formatMobileDisplay(payment.registerNumber)],
    ["Course Package", courseName],
    ["Payment Mode", payment.paymentMode],
    ["Reference", payment.referenceNumber || "—"],
    ["Amount Paid", formatINR(payment.amount)],
    ["Remaining Balance", formatINR(balanceRemaining)],
    ["Remarks", payment.remarks || "—"],
  ];

  details.forEach(([k, v]) => {
    doc.setFont("helvetica", "bold");
    doc.text(`${k}:`, left, y);
    doc.setFont("helvetica", "normal");
    doc.text(v, left + 120, y);
    y += 22;
  });

  y += 24;
  doc.setFontSize(8.5);
  doc.setTextColor(66, 73, 87);
  doc.text(`Recorded by: ${payment.recordedBy}`, left, y);

  doc.save(`${payment.receiptNumber}.pdf`);
}
