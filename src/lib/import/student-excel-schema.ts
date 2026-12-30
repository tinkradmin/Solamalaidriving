export interface StudentImportRowError {
  row: number;
  name?: string;
  mobile?: string;
  reason: string;
}

export interface StudentExcelColumnSpec {
  header: string;
  required: boolean;
  example: string;
  description: string;
}

export const STUDENT_EXCEL_COLUMNS: StudentExcelColumnSpec[] = [
  {
    header: "Student Name",
    required: true,
    example: "Arjun Kumar",
    description: "Full name of the student (minimum 2 characters).",
  },
  {
    header: "Mobile",
    required: true,
    example: "9876543210",
    description: "10-digit Indian mobile number (used as Register No).",
  },
  {
    header: "Course",
    required: false,
    example: "Basic",
    description: "Basic, Advanced, Refreshment, or Only License (defaults to Basic).",
  },
  {
    header: "Admission Date",
    required: false,
    example: "2026-11-15",
    description: "YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY, or Excel date (defaults to today).",
  },
  {
    header: "Address",
    required: false,
    example: "Anna Nagar, Madurai",
    description: "Student residential address (defaults to Madurai).",
  },
  {
    header: "Email",
    required: false,
    example: "arjun@example.com",
    description: "Optional email address.",
  },
  {
    header: "Course Fee",
    required: false,
    example: "8500",
    description: "Optional fee override in INR (defaults to Course package fee).",
  },
  {
    header: "Discount",
    required: false,
    example: "500",
    description: "Discount amount in INR (defaults to 0).",
  },
  {
    header: "Amount Paid",
    required: false,
    example: "5000",
    description: "Fee paid so far in INR; Balance Due is calculated automatically.",
  },
  {
    header: "Payment Mode",
    required: false,
    example: "UPI / GPay",
    description: "UPI / GPay, Cash, Card, or Bank Transfer (defaults to Cash).",
  },
  {
    header: "Status",
    required: false,
    example: "Active",
    description: "Active, Completed, or Inactive (defaults to Active).",
  },
  {
    header: "Theory Completed",
    required: false,
    example: "3",
    description: "Completed theory classes count (0 to 3).",
  },
  {
    header: "Simulator Completed",
    required: false,
    example: "4",
    description: "Completed simulator classes count (0 to 6).",
  },
  {
    header: "On-Road Completed",
    required: false,
    example: "6",
    description: "Completed on-road classes count (0 to 10).",
  },
  {
    header: "LLR Status",
    required: false,
    example: "LLR Issued",
    description: "Not Applied, Applied, or LLR Issued (defaults to Not Applied).",
  },
  {
    header: "LLR Number",
    required: false,
    example: "TN58-2026-00145",
    description: "Optional Learner Licence number.",
  },
  {
    header: "LLR Expiring Date",
    required: false,
    example: "2027-05-14",
    description: "Optional LLR expiry date (YYYY-MM-DD / DD-MM-YYYY).",
  },
  {
    header: "DL Status",
    required: false,
    example: "DL Test Scheduled",
    description: "Not Eligible, Applied, DL Test Scheduled, or DL Issued.",
  },
  {
    header: "DL Scheduled Date",
    required: false,
    example: "2026-12-28",
    description: "Optional Driving Licence test scheduled date.",
  },
  {
    header: "DL Number",
    required: false,
    example: "TN58-2026-00891",
    description: "Optional Driving Licence number (when issued).",
  },
  {
    header: "Notes",
    required: false,
    example: "Batch morning 9 AM",
    description: "Optional remarks or legacy register notes.",
  },
];
