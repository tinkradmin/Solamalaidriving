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
  enquiriesClearedV1?: boolean;
  admissionsClearedV1?: boolean;
  fullDataClearedV2?: boolean;
  vehiclesClearedV1?: boolean;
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

  const staff: StaffMember[] = [];

  const attendance: StaffAttendanceRecord[] = [];

  const payroll: PayrollRecord[] = [];

  const enquiries: Enquiry[] = [];

  const followUps: FollowUp[] = [];

  const messageLogs: MessageLog[] = [];

  const students: Student[] = [];

  const admissions: Admission[] = [];

  const feePayments: FeePayment[] = [];

  const vehicles: Vehicle[] = [];

  const vehicleLogs: VehicleLog[] = [];

  const classBookings: ClassBooking[] = [];

  const courseProgress: CourseProgress[] = [];

  const documents: StudentDocument[] = [];

  const incomeExpenses: IncomeExpenseEntry[] = [];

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

  const auditLogs: AuditLogEntry[] = [];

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
    enquiriesClearedV1: true,
    admissionsClearedV1: true,
    fullDataClearedV2: true,
    vehiclesClearedV1: true,
  };
}
