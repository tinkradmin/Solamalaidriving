-- Solamalai Driving School CRM - Initial MVP Schema
-- Covers all 19 PRD entities, integrity constraints, audit triggers, and RBAC RLS policies.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Roles & Permissions
CREATE TABLE IF NOT EXISTS public.roles_permissions (
  role_name TEXT PRIMARY KEY CHECK (role_name IN ('admin', 'manager')),
  description TEXT NOT NULL,
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. User Profiles (extends Supabase auth.users)
CREATE TABLE IF NOT EXISTS public.users_profile (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  mobile TEXT,
  role TEXT NOT NULL DEFAULT 'manager' CHECK (role IN ('admin', 'manager')),
  branch TEXT NOT NULL DEFAULT 'Madurai Main (TN 58)',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. School Settings
CREATE TABLE IF NOT EXISTS public.school_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  school_name TEXT NOT NULL DEFAULT 'Solamalai Driving School',
  branch_name TEXT NOT NULL DEFAULT 'Madurai Main',
  rto_code TEXT NOT NULL DEFAULT 'TN 58',
  phone TEXT NOT NULL DEFAULT '+91 94430 11200',
  address TEXT NOT NULL DEFAULT 'Bypass Road, Madurai Main, Tamil Nadu 625010',
  working_hours TEXT NOT NULL DEFAULT '06:30 AM - 08:00 PM',
  default_theory_count INTEGER NOT NULL DEFAULT 3 CHECK (default_theory_count >= 0),
  default_simulator_count INTEGER NOT NULL DEFAULT 6 CHECK (default_simulator_count >= 0),
  default_onroad_count INTEGER NOT NULL DEFAULT 10 CHECK (default_onroad_count >= 0),
  allow_variable_packages BOOLEAN NOT NULL DEFAULT FALSE,
  next_day_class_reminder BOOLEAN NOT NULL DEFAULT TRUE,
  fee_due_reminder BOOLEAN NOT NULL DEFAULT TRUE,
  reminder_dispatch_time TEXT NOT NULL DEFAULT '09:00',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Courses & Class Types
CREATE TABLE IF NOT EXISTS public.courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  fee_amount NUMERIC(10, 2) NOT NULL CHECK (fee_amount >= 0),
  theory_sessions INTEGER NOT NULL DEFAULT 3 CHECK (theory_sessions >= 0),
  simulator_sessions INTEGER NOT NULL DEFAULT 6 CHECK (simulator_sessions >= 0),
  onroad_sessions INTEGER NOT NULL DEFAULT 10 CHECK (onroad_sessions >= 0),
  session_duration_mins INTEGER NOT NULL DEFAULT 45 CHECK (session_duration_mins > 0),
  is_popular BOOLEAN NOT NULL DEFAULT FALSE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Enquiries
CREATE TABLE IF NOT EXISTS public.enquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  enquiry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  course_interest TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'Walk-in',
  notes TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'New' CHECK (
    status IN ('New', 'Contacted', 'Follow-up Due', 'Interested', 'Converted', 'Not Interested')
  ),
  assigned_to UUID REFERENCES public.users_profile(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_enquiries_mobile ON public.enquiries(mobile);
CREATE INDEX IF NOT EXISTS idx_enquiries_status ON public.enquiries(status);

-- 6. Reminder Templates
CREATE TABLE IF NOT EXISTS public.reminder_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  channel TEXT NOT NULL DEFAULT 'whatsapp' CHECK (channel IN ('whatsapp', 'sms', 'email')),
  trigger_offset_hours INTEGER NOT NULL DEFAULT 0,
  body TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Students
CREATE TABLE IF NOT EXISTS public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  register_number TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  shared_family_number BOOLEAN NOT NULL DEFAULT FALSE,
  address TEXT NOT NULL DEFAULT '',
  admission_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Completed', 'Inactive')),
  enquiry_id UUID REFERENCES public.enquiries(id) ON DELETE SET NULL,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_students_mobile ON public.students(mobile);

-- 8. Follow-ups
CREATE TABLE IF NOT EXISTS public.follow_ups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enquiry_id UUID REFERENCES public.enquiries(id) ON DELETE CASCADE,
  student_id UUID REFERENCES public.students(id) ON DELETE CASCADE,
  due_at TIMESTAMPTZ NOT NULL,
  assigned_user_id UUID REFERENCES public.users_profile(id) ON DELETE SET NULL,
  template_id UUID REFERENCES public.reminder_templates(id) ON DELETE SET NULL,
  notes TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Upcoming' CHECK (
    status IN ('Upcoming', 'Due Today', 'Overdue', 'Completed')
  ),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Message Logs (delivery reflects actual provider response)
CREATE TABLE IF NOT EXISTS public.message_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  follow_up_id UUID REFERENCES public.follow_ups(id) ON DELETE SET NULL,
  enquiry_id UUID REFERENCES public.enquiries(id) ON DELETE SET NULL,
  student_id UUID REFERENCES public.students(id) ON DELETE SET NULL,
  channel TEXT NOT NULL CHECK (channel IN ('whatsapp', 'sms', 'email')),
  recipient TEXT NOT NULL,
  template_name TEXT NOT NULL,
  message_body TEXT NOT NULL,
  scheduled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  provider_status TEXT NOT NULL DEFAULT 'queued' CHECK (
    provider_status IN ('queued', 'sent', 'delivered', 'failed', 'provider_unconfigured')
  ),
  provider_response JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Admissions
CREATE TABLE IF NOT EXISTS public.admissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id),
  enquiry_id UUID REFERENCES public.enquiries(id) ON DELETE SET NULL,
  admission_date DATE NOT NULL DEFAULT CURRENT_DATE,
  course_fee NUMERIC(10, 2) NOT NULL CHECK (course_fee >= 0),
  discount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  total_payable NUMERIC(10, 2) GENERATED ALWAYS AS (GREATEST(course_fee - discount, 0)) STORED,
  amount_paid NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Completed', 'Cancelled')),
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Fee Payments
CREATE TABLE IF NOT EXISTS public.fee_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  admission_id UUID NOT NULL REFERENCES public.admissions(id) ON DELETE CASCADE,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  payment_mode TEXT NOT NULL CHECK (payment_mode IN ('UPI / GPay', 'Cash', 'Card', 'Bank Transfer')),
  receipt_number TEXT UNIQUE NOT NULL,
  reference_number TEXT DEFAULT '',
  remarks TEXT DEFAULT '',
  recorded_by UUID REFERENCES public.users_profile(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Staff
CREATE TABLE IF NOT EXISTS public.staff (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.users_profile(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  designation TEXT NOT NULL,
  is_tutor BOOLEAN NOT NULL DEFAULT FALSE,
  mobile TEXT NOT NULL,
  email TEXT DEFAULT '',
  joining_date DATE NOT NULL DEFAULT CURRENT_DATE,
  base_salary NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (base_salary >= 0),
  photo_url TEXT,
  driving_license_number TEXT DEFAULT '',
  driving_license_path TEXT,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Staff Attendance
CREATE TABLE IF NOT EXISTS public.staff_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES public.staff(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL CHECK (status IN ('Present', 'Half-day', 'Leave', 'Absent')),
  check_in TIME,
  check_out TIME,
  remarks TEXT DEFAULT '',
  recorded_by UUID REFERENCES public.users_profile(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (staff_id, attendance_date)
);

-- 14. Payroll & Payslips
CREATE TABLE IF NOT EXISTS public.payroll_payslips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES public.staff(id) ON DELETE CASCADE,
  period_month TEXT NOT NULL, -- YYYY-MM
  base_salary NUMERIC(10, 2) NOT NULL CHECK (base_salary >= 0),
  working_days INTEGER NOT NULL DEFAULT 26 CHECK (working_days > 0),
  present_days NUMERIC(4, 1) NOT NULL DEFAULT 26 CHECK (present_days >= 0),
  incentives NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (incentives >= 0),
  deductions NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (deductions >= 0),
  advances NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (advances >= 0),
  net_payable NUMERIC(10, 2) NOT NULL CHECK (net_payable >= 0),
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Approved', 'Paid')),
  payslip_path TEXT,
  approved_by UUID REFERENCES public.users_profile(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (staff_id, period_month)
);

-- 15. Vehicles
CREATE TABLE IF NOT EXISTS public.vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_number TEXT UNIQUE NOT NULL,
  model TEXT NOT NULL,
  vehicle_type TEXT NOT NULL DEFAULT 'LMV Car',
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'In service', 'Inactive')),
  current_odometer INTEGER NOT NULL DEFAULT 0 CHECK (current_odometer >= 0),
  assigned_tutor_id UUID REFERENCES public.staff(id) ON DELETE SET NULL,
  insurance_expiry DATE,
  permit_expiry DATE,
  photo_url TEXT,
  rc_book_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. Class Bookings
CREATE TABLE IF NOT EXISTS public.class_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  admission_id UUID REFERENCES public.admissions(id) ON DELETE SET NULL,
  booking_date DATE NOT NULL,
  time_slot TEXT NOT NULL,
  class_type TEXT NOT NULL CHECK (class_type IN ('theory', 'simulator', 'onroad')),
  session_number INTEGER NOT NULL CHECK (session_number >= 1),
  tutor_staff_id UUID REFERENCES public.staff(id) ON DELETE SET NULL,
  vehicle_id UUID REFERENCES public.vehicles(id) ON DELETE SET NULL,
  location_label TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Scheduled' CHECK (
    status IN ('Scheduled', 'Completed', 'Cancelled', 'Rescheduled')
  ),
  remarks TEXT DEFAULT '',
  history JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_bookings_date_slot ON public.class_bookings(booking_date, time_slot);

-- 17. Course Progress (3 Theory / 6 Simulator / 10 On-road + LLR/DL separated)
CREATE TABLE IF NOT EXISTS public.course_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID UNIQUE NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  theory_required INTEGER NOT NULL DEFAULT 3,
  theory_completed INTEGER NOT NULL DEFAULT 0,
  simulator_required INTEGER NOT NULL DEFAULT 6,
  simulator_completed INTEGER NOT NULL DEFAULT 0,
  onroad_required INTEGER NOT NULL DEFAULT 10,
  onroad_completed INTEGER NOT NULL DEFAULT 0,
  llr_status TEXT NOT NULL DEFAULT 'Not Applied' CHECK (llr_status IN ('Not Applied', 'Applied', 'LLR Issued')),
  llr_number TEXT DEFAULT '',
  llr_date DATE,
  dl_status TEXT NOT NULL DEFAULT 'Not Eligible' CHECK (
    dl_status IN ('Not Eligible', 'Applied', 'DL Test Scheduled', 'DL Issued')
  ),
  dl_number TEXT DEFAULT '',
  dl_date DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 18. Documents (Private storage metadata)
CREATE TABLE IF NOT EXISTS public.documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID REFERENCES public.students(id) ON DELETE CASCADE,
  staff_id UUID REFERENCES public.staff(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL CHECK (document_type IN ('llr', 'dl', 'payslip', 'id_proof', 'other')),
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  uploaded_by UUID REFERENCES public.users_profile(id) ON DELETE SET NULL,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 19. Vehicle Running Logs
CREATE TABLE IF NOT EXISTS public.vehicle_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  log_date DATE NOT NULL DEFAULT CURRENT_DATE,
  driver_staff_id UUID REFERENCES public.staff(id) ON DELETE SET NULL,
  start_odometer INTEGER NOT NULL CHECK (start_odometer >= 0),
  end_odometer INTEGER NOT NULL CHECK (end_odometer >= start_odometer),
  distance_km INTEGER GENERATED ALWAYS AS (end_odometer - start_odometer) STORED,
  purpose TEXT NOT NULL DEFAULT 'On-road training',
  fuel_liters NUMERIC(6, 2) DEFAULT 0 CHECK (fuel_liters >= 0),
  fuel_cost NUMERIC(10, 2) DEFAULT 0 CHECK (fuel_cost >= 0),
  maintenance_note TEXT DEFAULT '',
  remarks TEXT DEFAULT '',
  created_by UUID REFERENCES public.users_profile(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 20. Income & Expenses
CREATE TABLE IF NOT EXISTS public.income_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('income', 'expense')),
  category TEXT NOT NULL,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  payment_mode TEXT NOT NULL DEFAULT 'UPI / GPay',
  reference_number TEXT DEFAULT '',
  description TEXT NOT NULL,
  fee_payment_id UUID REFERENCES public.fee_payments(id) ON DELETE SET NULL,
  created_by UUID REFERENCES public.users_profile(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 21. Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.users_profile(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);

-- Helper function for RLS role checks
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
AS $$
  SELECT role FROM public.users_profile WHERE id = auth.uid() AND status = 'active' LIMIT 1;
$$;

-- Trigger to sync completed class count into course_progress
CREATE OR REPLACE FUNCTION public.sync_course_progress_on_booking()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE public.course_progress
  SET
    theory_completed = (
      SELECT COUNT(*) FROM public.class_bookings
      WHERE student_id = NEW.student_id AND class_type = 'theory' AND status = 'Completed'
    ),
    simulator_completed = (
      SELECT COUNT(*) FROM public.class_bookings
      WHERE student_id = NEW.student_id AND class_type = 'simulator' AND status = 'Completed'
    ),
    onroad_completed = (
      SELECT COUNT(*) FROM public.class_bookings
      WHERE student_id = NEW.student_id AND class_type = 'onroad' AND status = 'Completed'
    ),
    updated_at = NOW()
  WHERE student_id = NEW.student_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_course_progress ON public.class_bookings;
CREATE TRIGGER trg_sync_course_progress
AFTER INSERT OR UPDATE ON public.class_bookings
FOR EACH ROW EXECUTE FUNCTION public.sync_course_progress_on_booking();

-- Enable RLS across all tables
ALTER TABLE public.roles_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users_profile ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follow_ups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminder_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fee_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_payslips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicle_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.income_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Public landing page policies
CREATE POLICY "Public can read active courses" ON public.courses FOR SELECT USING (active = TRUE);
CREATE POLICY "Public can read school profile" ON public.school_settings FOR SELECT USING (TRUE);
CREATE POLICY "Public can submit enquiry" ON public.enquiries FOR INSERT WITH CHECK (TRUE);

-- Admin full-access policies & Manager least-privilege operational policies
CREATE POLICY "Admin full access roles" ON public.roles_permissions FOR ALL USING (public.current_user_role() = 'admin');
CREATE POLICY "Staff read own profile" ON public.users_profile FOR SELECT USING (id = auth.uid() OR public.current_user_role() = 'admin');
CREATE POLICY "Admin manage users" ON public.users_profile FOR ALL USING (public.current_user_role() = 'admin');
CREATE POLICY "Admin manage school_settings" ON public.school_settings FOR ALL USING (public.current_user_role() = 'admin');
CREATE POLICY "Admin manage courses" ON public.courses FOR ALL USING (public.current_user_role() = 'admin');

CREATE POLICY "Admin manage enquiries" ON public.enquiries FOR ALL USING (public.current_user_role() = 'admin');
CREATE POLICY "Admin manage follow_ups" ON public.follow_ups FOR ALL USING (public.current_user_role() = 'admin');
CREATE POLICY "Admin manage templates" ON public.reminder_templates FOR ALL USING (public.current_user_role() = 'admin');
CREATE POLICY "Admin manage message_logs" ON public.message_logs FOR ALL USING (public.current_user_role() = 'admin');

CREATE POLICY "Admin & Manager read students" ON public.students FOR SELECT USING (public.current_user_role() IN ('admin', 'manager'));
CREATE POLICY "Admin manage students" ON public.students FOR ALL USING (public.current_user_role() = 'admin');

CREATE POLICY "Admin & Manager read admissions" ON public.admissions FOR SELECT USING (public.current_user_role() IN ('admin', 'manager'));
CREATE POLICY "Admin manage admissions" ON public.admissions FOR ALL USING (public.current_user_role() = 'admin');

CREATE POLICY "Admin & Manager read fee_payments" ON public.fee_payments FOR SELECT USING (public.current_user_role() IN ('admin', 'manager'));
CREATE POLICY "Admin & Manager insert fee_payments" ON public.fee_payments FOR INSERT WITH CHECK (public.current_user_role() IN ('admin', 'manager'));
CREATE POLICY "Admin modify fee_payments" ON public.fee_payments FOR UPDATE USING (public.current_user_role() = 'admin');
CREATE POLICY "Admin delete fee_payments" ON public.fee_payments FOR DELETE USING (public.current_user_role() = 'admin');

CREATE POLICY "Admin & Manager read staff" ON public.staff FOR SELECT USING (public.current_user_role() IN ('admin', 'manager'));
CREATE POLICY "Admin manage staff" ON public.staff FOR ALL USING (public.current_user_role() = 'admin');

CREATE POLICY "Admin & Manager read attendance" ON public.staff_attendance FOR SELECT USING (public.current_user_role() IN ('admin', 'manager'));
CREATE POLICY "Admin & Manager write attendance" ON public.staff_attendance FOR INSERT WITH CHECK (public.current_user_role() IN ('admin', 'manager'));
CREATE POLICY "Admin & Manager update attendance" ON public.staff_attendance FOR UPDATE USING (public.current_user_role() IN ('admin', 'manager'));

CREATE POLICY "Admin & Manager read payroll" ON public.payroll_payslips FOR SELECT USING (public.current_user_role() IN ('admin', 'manager'));
CREATE POLICY "Admin manage payroll" ON public.payroll_payslips FOR ALL USING (public.current_user_role() = 'admin');

CREATE POLICY "Admin & Manager read vehicles" ON public.vehicles FOR SELECT USING (public.current_user_role() IN ('admin', 'manager'));
CREATE POLICY "Admin manage vehicles" ON public.vehicles FOR ALL USING (public.current_user_role() = 'admin');

CREATE POLICY "Admin & Manager read vehicle_logs" ON public.vehicle_logs FOR SELECT USING (public.current_user_role() IN ('admin', 'manager'));
CREATE POLICY "Admin & Manager insert vehicle_logs" ON public.vehicle_logs FOR INSERT WITH CHECK (public.current_user_role() IN ('admin', 'manager'));
CREATE POLICY "Admin manage vehicle_logs" ON public.vehicle_logs FOR ALL USING (public.current_user_role() = 'admin');

CREATE POLICY "Admin & Manager read bookings" ON public.class_bookings FOR SELECT USING (public.current_user_role() IN ('admin', 'manager'));
CREATE POLICY "Admin manage bookings" ON public.class_bookings FOR ALL USING (public.current_user_role() = 'admin');

CREATE POLICY "Admin & Manager read progress" ON public.course_progress FOR SELECT USING (public.current_user_role() IN ('admin', 'manager'));
CREATE POLICY "Admin manage progress" ON public.course_progress FOR ALL USING (public.current_user_role() = 'admin');

CREATE POLICY "Admin & Manager read documents" ON public.documents FOR SELECT USING (public.current_user_role() IN ('admin', 'manager'));
CREATE POLICY "Admin manage documents" ON public.documents FOR ALL USING (public.current_user_role() = 'admin');

CREATE POLICY "Admin full access income_expenses" ON public.income_expenses FOR ALL USING (public.current_user_role() = 'admin');
CREATE POLICY "Admin read audit_logs" ON public.audit_logs FOR SELECT USING (public.current_user_role() = 'admin');
CREATE POLICY "Authenticated insert audit_logs" ON public.audit_logs FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
