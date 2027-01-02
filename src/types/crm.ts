export type UserRole = "owner" | "admin" | "manager";

export interface UserAccount {
  id: string;
  email: string;
  fullName: string;
  mobile: string;
  role: UserRole;
  branch: string;
  status: "active" | "inactive";
  photoUrl?: string;
  passwordHash?: string;
  hasPassword?: boolean;
  lastLoginAt: string;
}

export type EnquiryStatus =
  | "New"
  | "Contacted"
  | "Follow-up Due"
  | "Interested"
  | "Converted"
  | "Not Interested"
  | "Unconverted";

export interface Enquiry {
  id: string;
  prospectName: string;
  mobile: string;
  email?: string;
  address?: string;
  inquiryFor?: string;
  inquiryType?: "Hot" | "Cold" | "Warm";
  followUpDate?: string;
  enquiryDate: string;
  courseInterest: string;
  source: string;
  notes: string;
  status: EnquiryStatus;
  assignedTo: string;
  createdAt: string;
}

export type FollowUpStatus =
  | "Upcoming"
  | "Due Today"
  | "Overdue"
  | "Completed"
  | "Stopped";

export interface FollowUp {
  id: string;
  enquiryId: string;
  studentId?: string;
  prospectName: string;
  mobile: string;
  courseInterest: string;
  dueDate: string;
  dueTime: string;
  assignedUser: string;
  templateName: string;
  notes: string;
  responseNotes?: string;
  followUpStage?: 1 | 2 | 3 | 4;
  status: FollowUpStatus;
  completedAt?: string;
}

export type MessageDeliveryStatus =
  | "queued"
  | "sent"
  | "delivered"
  | "failed"
  | "provider_unconfigured";

export interface MessageLog {
  id: string;
  followUpId?: string;
  enquiryId?: string;
  studentId?: string;
  channel: "whatsapp" | "sms" | "email";
  recipient: string;
  templateName: string;
  messageBody: string;
  scheduledAt: string;
  providerStatus: MessageDeliveryStatus;
  providerResponse: string;
  createdAt: string;
}

export interface CoursePackage {
  id: string;
  code: string;
  name: string;
  feeAmount: number;
  theorySessions: number;
  simulatorSessions: number;
  onroadSessions: number;
  sessionDurationMins: number;
  isPopular: boolean;
  active: boolean;
}

export interface Student {
  id: string;
  registerNumber: string; // Student mobile number (subject to duplicate/shared handling)
  fullName: string;
  mobile: string;
  email?: string;
  sharedFamilyNumber: boolean;
  address: string;
  admissionDate: string;
  status: "Active" | "Completed" | "Inactive";
  enquiryId?: string;
  photoUrl?: string;
  notes: string;
}

export interface Admission {
  id: string;
  studentId: string;
  courseId: string;
  courseName: string;
  admissionDate: string;
  courseFee: number;
  discount: number;
  totalPayable: number;
  amountPaid: number;
  balance: number;
  status: "Active" | "Completed" | "Cancelled";
  enquiryId?: string;
  notes: string;
}

export type PaymentMode = "UPI / GPay" | "Cash" | "Card" | "Bank Transfer";

export interface FeePayment {
  id: string;
  studentId: string;
  admissionId: string;
  studentName: string;
  registerNumber: string;
  amount: number;
  paymentDate: string;
  paymentMode: PaymentMode;
  receiptNumber: string;
  referenceNumber: string;
  remarks: string;
  recordedBy: string;
}

export type ClassType = "theory" | "simulator" | "onroad";
export type BookingStatus = "Scheduled" | "Completed" | "Cancelled" | "Rescheduled";

export interface ClassBookingHistoryEntry {
  at: string;
  by: string;
  fromStatus: string;
  toStatus: string;
  note: string;
  previousDate?: string;
  previousTimeSlot?: string;
  previousClassLabel?: string;
  previousTutorName?: string;
  previousVehicleLabel?: string;
  newDate?: string;
  newTimeSlot?: string;
  reason?: string;
}

export interface ClassBooking {
  id: string;
  studentId: string;
  studentName: string;
  registerNumber: string;
  bookingDate: string;
  timeSlot: string;
  classType: ClassType;
  sessionNumber: number;
  totalSessionsForType: number;
  tutorStaffId: string;
  tutorName: string;
  vehicleId?: string;
  vehicleLabel: string;
  status: BookingStatus;
  remarks: string;
  history: ClassBookingHistoryEntry[];
}

export type LlrStatus = "Not Applied" | "Applied" | "LLR Issued";
export type DlStatus = "Not Eligible" | "Applied" | "DL Test Scheduled" | "DL Issued";

export interface CourseProgress {
  studentId: string;
  studentName: string;
  registerNumber: string;
  courseName: string;
  theoryRequired: number;
  theoryCompleted: number;
  simulatorRequired: number;
  simulatorCompleted: number;
  onroadRequired: number;
  onroadCompleted: number;
  llrStatus: LlrStatus;
  llrNumber: string;
  llrDate?: string;
  llrExpiryDate?: string;
  dlStatus: DlStatus;
  dlNumber: string;
  dlScheduledDate?: string;
  dlDate?: string;
}

export interface StudentDocument {
  id: string;
  studentId: string;
  documentType: "llr" | "dl" | "id_proof" | "other";
  fileName: string;
  fileType: string;
  storagePath: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface StaffMember {
  id: string;
  fullName: string;
  designation: string;
  isTutor: boolean;
  mobile: string;
  email: string;
  address?: string;
  joiningDate: string;
  baseSalary: number;
  status: "Active" | "Inactive";
  photoUrl?: string;
  drivingLicenseNumber?: string;
  drivingLicensePhotoUrl?: string;
  drivingLicenseFileName?: string;
}

export type AttendanceStatus =
  | "Present"
  | "Leave"
  | "Half day leave"
  | "Permission"
  | "Half-day"
  | "Absent";

export interface StaffAttendanceRecord {
  id: string;
  staffId: string;
  staffName: string;
  designation: string;
  attendanceDate: string;
  status: AttendanceStatus;
  checkIn: string;
  checkOut: string;
  remarks: string;
}

export interface PayrollRecord {
  id: string;
  staffId: string;
  staffName: string;
  designation: string;
  periodMonth: string; // YYYY-MM
  baseSalary: number;
  workingDays: number;
  presentDays: number;
  incentives: number;
  deductions: number;
  advances: number;
  netPayable: number;
  status: "Draft" | "Approved" | "Paid";
  approvedBy?: string;
  approvedAt?: string;
}

export interface Vehicle {
  id: string;
  registrationNumber: string;
  model: string;
  vehicleType: string;
  status: "Active" | "In service" | "Inactive";
  currentOdometer: number;
  assignedTutorId?: string;
  assignedTutorName: string;
  insuranceExpiry: string;
  permitExpiry: string;
  photoUrl?: string;
  rcBookFileName?: string;
  rcBookUrl?: string;
}

export interface VehicleLog {
  id: string;
  vehicleId: string;
  registrationNumber: string;
  model: string;
  logDate: string;
  driverStaffId: string;
  driverName: string;
  studentId?: string;
  studentName?: string;
  classDetails?: string;
  timeSlot?: string;
  startOdometer: number;
  endOdometer: number;
  distanceKm: number;
  purpose: string;
  fuelLiters: number;
  fuelCost: number;
  maintenanceNote: string;
  remarks: string;
}

export interface IncomeExpenseEntry {
  id: string;
  transactionType: "income" | "expense";
  category: string;
  amount: number;
  transactionDate: string;
  paymentMode: PaymentMode;
  referenceNumber: string;
  description: string;
  feePaymentId?: string;
  createdBy: string;
}

export interface ReminderTemplate {
  id: string;
  name: string;
  channel: "whatsapp" | "sms" | "email";
  triggerOffsetHours: number;
  body: string;
  active: boolean;
}

export interface SchoolSettings {
  schoolName: string;
  branchName: string;
  rtoCode: string;
  phone: string;
  address: string;
  workingHours: string;
  defaultTheoryCount: number;
  defaultSimulatorCount: number;
  defaultOnroadCount: number;
  allowVariablePackages: boolean;
  nextDayClassReminder: boolean;
  feeDueReminder: boolean;
  reminderDispatchTime: string;
}

export interface AuditLogEntry {
  id: string;
  actorName: string;
  actorRole: UserRole | "system" | "public";
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}
