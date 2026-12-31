import ExcelJS from "exceljs";
import { STUDENT_EXCEL_COLUMNS } from "@/lib/import/student-excel-schema";

export interface StudentTrackerExportRow {
  studentName: string;
  mobile: string;
  course: string;
  admissionDate: string;
  address: string;
  email: string;
  courseFee: number;
  discount: number;
  amountPaid: number;
  paymentMode: string;
  status: "Active" | "Completed" | "Inactive";
  theoryCompleted: number;
  simulatorCompleted: number;
  onroadCompleted: number;
  llrStatus: string;
  llrNumber: string;
  llrExpiryDate: string;
  dlStatus: string;
  dlScheduledDate: string;
  dlNumber: string;
  notes: string;
}

const TEAL_PRIMARY = "FF01677C";
const KPI_HEADER_BG = "FFEAEEF0";
const KPI_VALUE_BG = "FFF5F9FC";
const KPI_LABEL_TEXT = "FF344952";
const KPI_BORDER_COLOR = "FF6F787B";
const TABLE_BORDER_COLOR = "FFCEE6EF";
const BODY_TEXT_COLOR = "FF161C1E";
const ZEBRA_ALT_BG = "FFF5F9FC";

const THIN_TEAL_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: TABLE_BORDER_COLOR } },
  left: { style: "thin", color: { argb: TABLE_BORDER_COLOR } },
  bottom: { style: "thin", color: { argb: TABLE_BORDER_COLOR } },
  right: { style: "thin", color: { argb: TABLE_BORDER_COLOR } },
};

const STUDENT_REGISTER_COLUMNS: Array<{
  col: number;
  header: string;
  width: number;
  align?: "left" | "center" | "right";
  numFmt?: string;
}> = [
  { col: 2, header: "Student Name", width: 24, align: "left" },
  { col: 3, header: "Mobile", width: 15, align: "center", numFmt: "@" },
  { col: 4, header: "Course", width: 16, align: "center" },
  { col: 5, header: "Admission Date", width: 15, align: "center", numFmt: "yyyy-mm-dd" },
  { col: 6, header: "Address", width: 24, align: "left" },
  { col: 7, header: "Email", width: 24, align: "left" },
  { col: 8, header: "Course Fee", width: 14, align: "right", numFmt: "₹#,##0" },
  { col: 9, header: "Discount", width: 12, align: "right", numFmt: "₹#,##0" },
  { col: 10, header: "Amount Paid", width: 14, align: "right", numFmt: "₹#,##0" },
  { col: 11, header: "Balance Due", width: 15, align: "right", numFmt: "₹#,##0" },
  { col: 12, header: "Payment Mode", width: 16, align: "center" },
  { col: 13, header: "Status", width: 13, align: "center" },
  { col: 14, header: "Theory Completed", width: 17, align: "center", numFmt: "0" },
  { col: 15, header: "Simulator Completed", width: 19, align: "center", numFmt: "0" },
  { col: 16, header: "On-Road Completed", width: 18, align: "center", numFmt: "0" },
  { col: 17, header: "LLR Status", width: 15, align: "center" },
  { col: 18, header: "LLR Number", width: 20, align: "center", numFmt: "@" },
  { col: 19, header: "LLR Expiring Date", width: 17, align: "center", numFmt: "yyyy-mm-dd" },
  { col: 20, header: "DL Status", width: 19, align: "center" },
  { col: 21, header: "DL Scheduled Date", width: 17, align: "center", numFmt: "yyyy-mm-dd" },
  { col: 22, header: "DL Number", width: 20, align: "center", numFmt: "@" },
  { col: 23, header: "Notes", width: 32, align: "left" },
];

function styleCardRange(
  ws: ExcelJS.Worksheet,
  startCol: number,
  endCol: number,
  labelRow: number,
  valueRow: number
) {
  for (let c = startCol; c <= endCol; c += 1) {
    const topCell = ws.getCell(labelRow, c);
    topCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: KPI_HEADER_BG },
    };
    topCell.border = {
      top: { style: "thin", color: { argb: KPI_BORDER_COLOR } },
      left: c === startCol ? { style: "thin", color: { argb: KPI_BORDER_COLOR } } : undefined,
      right: c === endCol ? { style: "thin", color: { argb: KPI_BORDER_COLOR } } : undefined,
    };

    const botCell = ws.getCell(valueRow, c);
    botCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: KPI_VALUE_BG },
    };
    botCell.border = {
      bottom: { style: "thin", color: { argb: KPI_BORDER_COLOR } },
      left: c === startCol ? { style: "thin", color: { argb: KPI_BORDER_COLOR } } : undefined,
      right: c === endCol ? { style: "thin", color: { argb: KPI_BORDER_COLOR } } : undefined,
    };
  }
}

export function addStudentRegisterSheet(
  wb: ExcelJS.Workbook,
  rows: StudentTrackerExportRow[],
  options?: { title?: string; blankFormulaRows?: number }
) {
  const ws = wb.addWorksheet("Student Register", {
    views: [{ state: "frozen", ySplit: 7, showGridLines: false }],
  });

  ws.getColumn(1).width = 3;
  for (const colDef of STUDENT_REGISTER_COLUMNS) {
    ws.getColumn(colDef.col).width = colDef.width;
  }

  // Row 2: Title banner
  ws.getRow(1).height = 10;
  ws.getRow(2).height = 34;
  ws.mergeCells("B2:J2");
  const titleCell = ws.getCell("B2");
  titleCell.value = options?.title || "Driving School Student Tracker";
  titleCell.font = {
    name: "Roboto",
    size: 22,
    bold: true,
    color: { argb: TEAL_PRIMARY },
  };
  titleCell.alignment = { vertical: "middle", horizontal: "left" };

  ws.getRow(3).height = 8;

  const extraBlankRows = options?.blankFormulaRows ?? 25;
  const totalDataRows = Math.max(rows.length + extraBlankRows, 50);
  const lastDataRow = 7 + totalDataRows;

  // Row 4-5: KPI Summary Cards
  ws.getRow(4).height = 22;
  ws.getRow(5).height = 34;

  const totalStudentsCount = rows.length;
  const activeStudentsCount = rows.filter((r) => r.status === "Active").length;
  const totalCollected = rows.reduce((s, r) => s + r.amountPaid, 0);
  const totalBalanceDue = rows.reduce(
    (s, r) => s + Math.max(r.courseFee - r.discount - r.amountPaid, 0),
    0
  );
  const dlIssuedCount = rows.filter((r) => r.dlStatus === "DL Issued").length;

  const kpiCards: Array<{
    startCol: number;
    endCol: number;
    labelRange: string;
    valueRange: string;
    label: string;
    formula: string;
    result: number;
    numFmt: string;
  }> = [
    {
      startCol: 2,
      endCol: 4,
      labelRange: "B4:D4",
      valueRange: "B5:D5",
      label: "TOTAL STUDENTS",
      formula: `COUNTA(B8:B${lastDataRow})`,
      result: totalStudentsCount,
      numFmt: "#,##0",
    },
    {
      startCol: 5,
      endCol: 7,
      labelRange: "E4:G4",
      valueRange: "E5:G5",
      label: "ACTIVE STUDENTS",
      formula: `COUNTIF(M8:M${lastDataRow},"Active")`,
      result: activeStudentsCount,
      numFmt: "#,##0",
    },
    {
      startCol: 8,
      endCol: 10,
      labelRange: "H4:J4",
      valueRange: "H5:J5",
      label: "TOTAL COLLECTED",
      formula: `SUM(J8:J${lastDataRow})`,
      result: totalCollected,
      numFmt: "₹#,##0",
    },
    {
      startCol: 11,
      endCol: 13,
      labelRange: "K4:M4",
      valueRange: "K5:M5",
      label: "TOTAL BALANCE DUE",
      formula: `SUM(K8:K${lastDataRow})`,
      result: totalBalanceDue,
      numFmt: "₹#,##0",
    },
    {
      startCol: 14,
      endCol: 16,
      labelRange: "N4:P4",
      valueRange: "N5:P5",
      label: "DL ISSUED",
      formula: `COUNTIF(T8:T${lastDataRow},"DL Issued")`,
      result: dlIssuedCount,
      numFmt: "#,##0",
    },
  ];

  for (const card of kpiCards) {
    styleCardRange(ws, card.startCol, card.endCol, 4, 5);
    ws.mergeCells(card.labelRange);
    ws.mergeCells(card.valueRange);

    const lblCell = ws.getCell(4, card.startCol);
    lblCell.value = card.label;
    lblCell.font = {
      name: "Roboto",
      size: 9,
      bold: true,
      color: { argb: KPI_LABEL_TEXT },
    };
    lblCell.alignment = { vertical: "middle", horizontal: "center" };

    const valCell = ws.getCell(5, card.startCol);
    valCell.value = { formula: card.formula, result: card.result };
    valCell.font = {
      name: "Roboto",
      size: 20,
      bold: true,
      color: { argb: TEAL_PRIMARY },
    };
    valCell.numFmt = card.numFmt;
    valCell.alignment = { vertical: "middle", horizontal: "center" };
  }

  ws.getRow(6).height = 10;

  // Row 7: Table Header
  const headerRow = ws.getRow(7);
  headerRow.height = 28;
  for (const colDef of STUDENT_REGISTER_COLUMNS) {
    const cell = headerRow.getCell(colDef.col);
    cell.value = colDef.header;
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
    cell.border = THIN_TEAL_BORDER;
    cell.alignment = {
      vertical: "middle",
      horizontal: colDef.align || "left",
      wrapText: true,
    };
  }

  // Data rows (8 .. lastDataRow)
  for (let i = 0; i < totalDataRows; i += 1) {
    const rowIdx = 8 + i;
    const row = ws.getRow(rowIdx);
    row.height = 22;
    const data = rows[i];
    const isAlt = i % 2 === 1;

    const valuesByCol: Record<number, ExcelJS.CellValue> = data
      ? {
          2: data.studentName,
          3: data.mobile,
          4: data.course,
          5: data.admissionDate || "",
          6: data.address,
          7: data.email || "",
          8: data.courseFee,
          9: data.discount,
          10: data.amountPaid,
          11: {
            formula: `IF(B${rowIdx}="","",IFERROR(N(H${rowIdx})-N(I${rowIdx})-N(J${rowIdx}),0))`,
            result: Math.max(data.courseFee - data.discount - data.amountPaid, 0),
          },
          12: data.paymentMode || "",
          13: data.status,
          14: data.theoryCompleted,
          15: data.simulatorCompleted,
          16: data.onroadCompleted,
          17: data.llrStatus,
          18: data.llrNumber || "",
          19: data.llrExpiryDate || "",
          20: data.dlStatus,
          21: data.dlScheduledDate || "",
          22: data.dlNumber || "",
          23: data.notes || "",
        }
      : {
          11: {
            formula: `IF(B${rowIdx}="","",IFERROR(N(H${rowIdx})-N(I${rowIdx})-N(J${rowIdx}),0))`,
          },
        };

    for (const colDef of STUDENT_REGISTER_COLUMNS) {
      const cell = row.getCell(colDef.col);
      if (valuesByCol[colDef.col] !== undefined) {
        cell.value = valuesByCol[colDef.col];
      }
      cell.font = {
        name: "Roboto",
        size: 10,
        color: { argb: BODY_TEXT_COLOR },
      };
      if (isAlt) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: ZEBRA_ALT_BG },
        };
      }
      cell.border = THIN_TEAL_BORDER;
      if (colDef.numFmt) {
        cell.numFmt = colDef.numFmt;
      }
      cell.alignment = {
        vertical: "middle",
        horizontal: colDef.align || "left",
        wrapText: colDef.col === 23 || colDef.col === 6,
      };
    }
  }

  ws.autoFilter = `B7:W${7 + Math.max(rows.length, 1)}`;
  return ws;
}

export function addFieldGuideSheet(wb: ExcelJS.Workbook) {
  const ws = wb.addWorksheet("Field Guide", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  ws.getColumn(1).width = 24;
  ws.getColumn(2).width = 14;
  ws.getColumn(3).width = 24;
  ws.getColumn(4).width = 62;

  const headers = [
    "Column Header",
    "Required",
    "Example Value",
    "Accepted Format & Notes",
  ];
  const headerRow = ws.getRow(1);
  headerRow.height = 26;
  headers.forEach((h, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = h;
    cell.font = { name: "Roboto", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: TEAL_PRIMARY } };
    cell.border = THIN_TEAL_BORDER;
    cell.alignment = { vertical: "middle", horizontal: "left" };
  });

  STUDENT_EXCEL_COLUMNS.forEach((col, i) => {
    const row = ws.getRow(i + 2);
    row.height = 20;
    const isAlt = i % 2 === 1;
    const vals = [
      col.header,
      col.required ? "Required" : "Optional",
      col.example,
      col.description,
    ];
    vals.forEach((val, idx) => {
      const cell = row.getCell(idx + 1);
      cell.value = val;
      cell.font = {
        name: "Roboto",
        size: 10,
        bold: idx === 0,
        color: { argb: idx === 1 && col.required ? "FFB91C1C" : BODY_TEXT_COLOR },
      };
      if (isAlt) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ZEBRA_ALT_BG } };
      }
      cell.border = THIN_TEAL_BORDER;
      cell.alignment = { vertical: "middle", horizontal: "left", wrapText: idx === 3 };
    });
  });

  return ws;
}

export async function buildStudentTrackerWorkbookBuffer(
  rows: StudentTrackerExportRow[],
  options?: { title?: string; blankFormulaRows?: number }
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Solamalai Driving School CRM";
  wb.created = new Date();
  addStudentRegisterSheet(wb, rows, options);
  addFieldGuideSheet(wb);
  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
