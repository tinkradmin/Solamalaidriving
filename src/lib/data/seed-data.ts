import {
  Admission,
  AuditLogEntry,
  ClassBooking,
  CoursePackage,
  CourseProgress,
  Enquiry,
  FeePayment,
  FollowUp,
  IncomeExpenseEntry,
  MessageLog,
  PayrollRecord,
  ReminderTemplate,
  SchoolSettings,
  StaffAttendanceRecord,
  StaffMember,
  Student,
  StudentDocument,
  UserAccount,
  Vehicle,
  VehicleLog,
} from "@/types/crm";
import { currentMonthKey, todayIsoDate } from "@/lib/format";

export interface CrmDatabase {
  users: UserAccount[];
  schoolSettings: SchoolSettings;
  courses: CoursePackage[];
  enquiries: Enquiry[];
  followUps: FollowUp[];
  messageLogs: MessageLog[];
  students: Student[];
  admissions: Admission[];
  feePayments: FeePayment[];
  staff: StaffMember[];
  attendance: StaffAttendanceRecord[];
  payroll: PayrollRecord[];
  vehicles: Vehicle[];
  vehicleLogs: VehicleLog[];
  classBookings: ClassBooking[];
  courseProgress: CourseProgress[];
  documents: StudentDocument[];
  incomeExpenses: IncomeExpenseEntry[];
  reminderTemplates: ReminderTemplate[];
  auditLogs: AuditLogEntry[];
}

export const DEFAULT_COURSES: CoursePackage[] = [
  {
    id: "crs-basic",
    code: "BASIC",
    name: "Basic",
    feeAmount: 8500,
    theorySessions: 3,
    simulatorSessions: 6,
    onroadSessions: 10,
    sessionDurationMins: 45,
    isPopular: false,
    active: true,
  },
  {
    id: "crs-advanced",
    code: "ADVANCED",
    name: "Advanced",
    feeAmount: 10500,
    theorySessions: 3,
    simulatorSessions: 6,
    onroadSessions: 10,
    sessionDurationMins: 45,
    isPopular: true,
    active: true,
  },
  {
    id: "crs-refreshment",
    code: "REFRESH",
    name: "Refreshment",
    feeAmount: 4500,
    theorySessions: 3,
    simulatorSessions: 6,
    onroadSessions: 10,
    sessionDurationMins: 45,
    isPopular: false,
    active: true,
  },
  {
    id: "crs-license",
    code: "LICENSE",
    name: "Only License",
    feeAmount: 3000,
    theorySessions: 0,
    simulatorSessions: 0,
    onroadSessions: 0,
    sessionDurationMins: 45,
    isPopular: false,
    active: true,
  },
];

export const AVENUES_MANAGER_ACCOUNT: UserAccount = {
  id: "usr-mgr-avenues",
  email: "creativedesigns@avenuesads.com",
  fullName: "Creative Designs",
  mobile: "",
  role: "manager",
  branch: "Madurai Main (TN 58)",
  status: "active",
  passwordHash:
    "d384833be4ef2aa5ebddae8fffec6bf4:89ba411cc664001fcc0d5e59e76db6284821a2850c43328801d66b26bbdaec405bf53a0dd09772473ddc73824991d97a26cfe8b4deadadfbde9bee2feb5a571c",
  lastLoginAt: "",
};

export function createSeedDatabase(): CrmDatabase {
  const today = todayIsoDate();
  const month = currentMonthKey();

  const users: UserAccount[] = [
    {
      id: "usr-admin-1",
      email: "meenakshi@solamalaidrivingschool.in",
      fullName: "Meenakshi Sundaram",
      mobile: "9443011200",
      role: "admin",
      branch: "Madurai Main (TN 58)",
      status: "active",
      lastLoginAt: new Date().toISOString(),
    },
    {
      id: "usr-mgr-1",
      email: "ramesh@solamalaidrivingschool.in",
      fullName: "Ramesh Babu",
      mobile: "9842177410",
      role: "manager",
      branch: "Madurai Main (TN 58)",
      status: "active",
      lastLoginAt: new Date().toISOString(),
    },
    { ...AVENUES_MANAGER_ACCOUNT, lastLoginAt: new Date().toISOString() },
  ];

  const schoolSettings: SchoolSettings = {
    schoolName: "Solamalai Driving School",
    branchName: "Madurai Main",
    rtoCode: "TN 58",
    phone: "+91 94430 11200",
    address: "Bypass Road, Madurai Main, Tamil Nadu 625010",
    workingHours: "06:30 AM - 08:00 PM",
    defaultTheoryCount: 3,
    defaultSimulatorCount: 6,
    defaultOnroadCount: 10,
    allowVariablePackages: false,
    nextDayClassReminder: true,
    feeDueReminder: true,
    reminderDispatchTime: "09:00",
  };

  const courses: CoursePackage[] = DEFAULT_COURSES.map((c) => ({ ...c }));

  const staff: StaffMember[] = [
    {
      id: "stf-1",
      fullName: "Ramesh Babu",
      designation: "Branch Manager",
      isTutor: false,
      mobile: "9842177410",
      email: "ramesh@solamalaidrivingschool.in",
      joiningDate: "2022-04-10",
      baseSalary: 28000,
      status: "Active",
    },
    {
      id: "stf-2",
      fullName: "Senthil Nathan",
      designation: "Senior Instructor",
      isTutor: true,
      mobile: "9789033104",
      email: "senthil@solamalaidrivingschool.in",
      joiningDate: "2021-08-15",
      baseSalary: 22500,
      status: "Active",
    },
    {
      id: "stf-3",
      fullName: "Kavitha Devi",
      designation: "Simulator & Theory Instructor",
      isTutor: true,
      mobile: "9443288120",
      email: "kavitha@solamalaidrivingschool.in",
      joiningDate: "2023-01-20",
      baseSalary: 19200,
      status: "Active",
    },
    {
      id: "stf-4",
      fullName: "Muruganandam P",
      designation: "Two-Wheeler & LMV Instructor",
      isTutor: true,
      mobile: "9894155320",
      email: "murugan@solamalaidrivingschool.in",
      joiningDate: "2023-06-05",
      baseSalary: 18500,
      status: "Active",
    },
  ];

  const attendance: StaffAttendanceRecord[] = [
    {
      id: "att-1",
      staffId: "stf-1",
      staffName: "Ramesh Babu",
      designation: "Branch Manager",
      attendanceDate: today,
      status: "Present",
      checkIn: "08:30",
      checkOut: "",
      remarks: "",
    },
    {
      id: "att-2",
      staffId: "stf-2",
      staffName: "Senthil Nathan",
      designation: "Senior Instructor",
      attendanceDate: today,
      status: "Present",
      checkIn: "07:00",
      checkOut: "",
      remarks: "",
    },
    {
      id: "att-3",
      staffId: "stf-3",
      staffName: "Kavitha Devi",
      designation: "Simulator & Theory Instructor",
      attendanceDate: today,
      status: "Leave",
      checkIn: "",
      checkOut: "",
      remarks: "Casual leave approved",
    },
    {
      id: "att-4",
      staffId: "stf-4",
      staffName: "Muruganandam P",
      designation: "Two-Wheeler & LMV Instructor",
      attendanceDate: today,
      status: "Present",
      checkIn: "07:15",
      checkOut: "",
      remarks: "",
    },
  ];

  const payroll: PayrollRecord[] = staff.map((s) => ({
    id: `pay-${s.id}-${month}`,
    staffId: s.id,
    staffName: s.fullName,
    designation: s.designation,
    periodMonth: month,
    baseSalary: s.baseSalary,
    workingDays: 26,
    presentDays: s.id === "stf-3" ? 25 : 26,
    incentives: s.id === "stf-2" ? 1000 : 0,
    deductions: 0,
    advances: 0,
    netPayable:
      s.id === "stf-3"
        ? Math.round((s.baseSalary * 25) / 26)
        : s.baseSalary + (s.id === "stf-2" ? 1000 : 0),
    status: "Draft",
  }));

  const enquiries: Enquiry[] = [
    {
      id: "enq-1",
      prospectName: "Divya Bharathi",
      mobile: "9486231047",
      enquiryDate: today,
      courseInterest: "2W + LMV Combo",
      source: "Website",
      notes: "Ready for Dec morning batch; requested fee breakdown.",
      status: "Follow-up Due",
      assignedTo: "Meenakshi Sundaram",
      createdAt: new Date().toISOString(),
    },
    {
      id: "enq-2",
      prospectName: "Aravind Kumar",
      mobile: "9842589014",
      enquiryDate: "2026-11-20",
      courseInterest: "LMV Car",
      source: "Phone Call",
      notes: "Requested weekend simulator slot details.",
      status: "Follow-up Due",
      assignedTo: "Meenakshi Sundaram",
      createdAt: new Date().toISOString(),
    },
    {
      id: "enq-3",
      prospectName: "Deepak Rajendran",
      mobile: "9894210344",
      enquiryDate: "2026-11-18",
      courseInterest: "LMV Car",
      source: "Walk-in",
      notes: "Visited Madurai Main desk and confirmed morning batch.",
      status: "Converted",
      assignedTo: "Meenakshi Sundaram",
      createdAt: new Date().toISOString(),
    },
    {
      id: "enq-4",
      prospectName: "Sangeetha R",
      mobile: "9600451822",
      enquiryDate: today,
      courseInterest: "Two-wheeler",
      source: "Referral",
      notes: "Needs ladies instructor morning slot.",
      status: "New",
      assignedTo: "Meenakshi Sundaram",
      createdAt: new Date().toISOString(),
    },
  ];

  const followUps: FollowUp[] = [
    {
      id: "fu-1",
      enquiryId: "enq-1",
      prospectName: "Divya Bharathi",
      mobile: "9486231047",
      courseInterest: "2W + LMV Combo",
      dueDate: today,
      dueTime: "10:30",
      assignedUser: "Meenakshi Sundaram",
      templateName: "Enquiry Follow-up",
      notes: "Ready for Dec morning batch; needs fee breakdown.",
      status: "Due Today",
    },
    {
      id: "fu-2",
      enquiryId: "enq-2",
      prospectName: "Aravind Kumar",
      mobile: "9842589014",
      courseInterest: "LMV Car",
      dueDate: "2026-11-21",
      dueTime: "11:00",
      assignedUser: "Meenakshi Sundaram",
      templateName: "Enquiry Follow-up",
      notes: "Requested weekend simulator slot details.",
      status: "Overdue",
    },
  ];

  const messageLogs: MessageLog[] = [
    {
      id: "msg-1",
      followUpId: "fu-1",
      enquiryId: "enq-1",
      channel: "whatsapp",
      recipient: "9486231047",
      templateName: "Enquiry Follow-up",
      messageBody:
        "Vanakkam Divya Bharathi, greetings from Solamalai Driving School (Madurai Main). Following up on your 2W + LMV Combo enquiry.",
      scheduledAt: new Date().toISOString(),
      providerStatus: "provider_unconfigured",
      providerResponse: "No active WhatsApp Business / SMS provider configured in .env.local",
      createdAt: new Date().toISOString(),
    },
  ];

  const students: Student[] = [];

  const admissions: Admission[] = [];

  const feePayments: FeePayment[] = [];

  const vehicles: Vehicle[] = [
    {
      id: "veh-1",
      registrationNumber: "TN 58 BX 4920",
      model: "Maruti Swift",
      vehicleType: "LMV Car",
      status: "Active",
      currentOdometer: 48240,
      assignedTutorId: "stf-2",
      assignedTutorName: "Senthil Nathan",
      insuranceExpiry: "2027-03-15",
      permitExpiry: "2027-06-30",
    },
    {
      id: "veh-2",
      registrationNumber: "TN 58 CD 1184",
      model: "Hyundai i10",
      vehicleType: "LMV Car",
      status: "Active",
      currentOdometer: 36180,
      assignedTutorId: "stf-4",
      assignedTutorName: "Muruganandam P",
      insuranceExpiry: "2027-05-10",
      permitExpiry: "2027-08-20",
    },
    {
      id: "veh-3",
      registrationNumber: "TN 58 AQ 7702",
      model: "Maruti WagonR",
      vehicleType: "LMV Car",
      status: "In service",
      currentOdometer: 62910,
      assignedTutorId: undefined,
      assignedTutorName: "Unassigned",
      insuranceExpiry: "2027-01-28",
      permitExpiry: "2027-04-12",
    },
  ];

  const vehicleLogs: VehicleLog[] = [
    {
      id: "vlog-1",
      vehicleId: "veh-1",
      registrationNumber: "TN 58 BX 4920",
      model: "Maruti Swift",
      logDate: today,
      driverStaffId: "stf-2",
      driverName: "Senthil Nathan",
      startOdometer: 48156,
      endOdometer: 48240,
      distanceKm: 84,
      purpose: "Morning & afternoon LMV road sessions",
      fuelLiters: 0,
      fuelCost: 0,
      maintenanceNote: "",
      remarks: "Smooth clutch operation",
    },
    {
      id: "vlog-2",
      vehicleId: "veh-2",
      registrationNumber: "TN 58 CD 1184",
      model: "Hyundai i10",
      logDate: today,
      driverStaffId: "stf-4",
      driverName: "Muruganandam P",
      startOdometer: 36118,
      endOdometer: 36180,
      distanceKm: 62,
      purpose: "On-road city traffic sessions",
      fuelLiters: 22.5,
      fuelCost: 2400,
      maintenanceNote: "",
      remarks: "Full tank refuelled",
    },
  ];

  const classBookings: ClassBooking[] = [];

  const courseProgress: CourseProgress[] = [];

  const documents: StudentDocument[] = [];

  const incomeExpenses: IncomeExpenseEntry[] = [
    {
      id: "fin-2",
      transactionType: "expense",
      category: "Fuel",
      amount: 2400,
      transactionDate: today,
      paymentMode: "Cash",
      referenceNumber: "FUEL-441",
      description: "Fuel · TN 58 CD 1184",
      createdBy: "Ramesh Babu",
    },
  ];

  const reminderTemplates: ReminderTemplate[] = [
    {
      id: "tpl-1",
      name: "Enquiry Follow-up",
      channel: "whatsapp",
      triggerOffsetHours: 0,
      body: "Vanakkam {{name}}, greetings from Solamalai Driving School (Madurai Main). Following up on your {{course}} enquiry. Call us at +91 94430 11200 to confirm your batch.",
      active: true,
    },
    {
      id: "tpl-2",
      name: "Next-day Class Reminder",
      channel: "sms",
      triggerOffsetHours: -16,
      body: "Reminder: Your {{class_type}} driving session is scheduled tomorrow at {{time_slot}} with {{tutor}}. Please carry your LLR copy.",
      active: true,
    },
    {
      id: "tpl-3",
      name: "Fee Balance Reminder",
      channel: "whatsapp",
      triggerOffsetHours: 0,
      body: "Dear {{name}}, a balance of Rs. {{balance}} is pending for your {{course}} admission (Reg: {{register_number}}).",
      active: true,
    },
  ];

  const auditLogs: AuditLogEntry[] = [
    {
      id: "aud-1",
      actorName: "Meenakshi Sundaram",
      actorRole: "admin",
      action: "CONVERT_ENQUIRY",
      entityType: "admission",
      entityId: "adm-2",
      details: "Converted Deepak Rajendran (9894210344) to LMV Car admission",
      createdAt: new Date().toISOString(),
    },
  ];

  return {
    users,
    schoolSettings,
    courses,
    enquiries,
    followUps,
    messageLogs,
    students,
    admissions,
    feePayments,
    staff,
    attendance,
    payroll,
    vehicles,
    vehicleLogs,
    classBookings,
    courseProgress,
    documents,
    incomeExpenses,
    reminderTemplates,
    auditLogs,
  };
}
