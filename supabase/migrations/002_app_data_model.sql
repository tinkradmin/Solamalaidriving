-- Solamalai Driving School CRM - Application data model (Supabase-backed store)
--
-- Migration 001 modelled an idealised relational schema that the application never used.
-- This migration replaces the business-data tables so they mirror the app's TypeScript types
-- (src/types/crm.ts) one-to-one. Text ids ("enq-ab12cd34"), text dates (ISO strings) and the
-- denormalised name fields are kept exactly as the app produces them.
--
-- Kept from 001: roles_permissions, users_profile (linked to auth.users), school_settings.
-- Replaced     : every other table. Safe on a fresh project; on a project that already ran 001 it
--                discards whatever rows those (unused) tables held.
--
-- Access model: the Next.js server talks to Postgres with the service-role key and enforces
-- admin/manager permissions in application code (src/lib/auth/rbac.ts). RLS is enabled on every
-- table with NO policies, so the anon/authenticated keys cannot read or write business data.

-- ---------------------------------------------------------------------------
-- Drop the 001 business tables (and the trigger that targeted their old shape)
-- ---------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_sync_course_progress ON public.class_bookings;
DROP FUNCTION IF EXISTS public.sync_course_progress_on_booking();

DROP TABLE IF EXISTS
  public.audit_logs,
  public.income_expenses,
  public.vehicle_logs,
  public.documents,
  public.course_progress,
  public.class_bookings,
  public.vehicles,
  public.payroll_payslips,
  public.staff_attendance,
  public.staff,
  public.fee_payments,
  public.admissions,
  public.message_logs,
  public.follow_ups,
  public.students,
  public.reminder_templates,
  public.enquiries,
  public.courses
CASCADE;

-- Every table carries `seq`, an insertion counter used to give lists a stable order.

CREATE TABLE public.courses (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  fee_amount NUMERIC NOT NULL DEFAULT 0,
  theory_sessions NUMERIC NOT NULL DEFAULT 0,
  simulator_sessions NUMERIC NOT NULL DEFAULT 0,
  onroad_sessions NUMERIC NOT NULL DEFAULT 0,
  session_duration_mins NUMERIC NOT NULL DEFAULT 45,
  is_popular BOOLEAN NOT NULL DEFAULT FALSE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  seq BIGINT GENERATED ALWAYS AS IDENTITY
);

CREATE TABLE public.reminder_templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  channel TEXT NOT NULL,
  trigger_offset_hours NUMERIC NOT NULL DEFAULT 0,
  body TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  seq BIGINT GENERATED ALWAYS AS IDENTITY
);

CREATE TABLE public.enquiries (
  id TEXT PRIMARY KEY,
  prospect_name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  email TEXT,
  address TEXT,
  inquiry_for TEXT,
  inquiry_type TEXT,
  follow_up_date TEXT,
  enquiry_date TEXT NOT NULL,
  course_interest TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'New',
  assigned_to TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  seq BIGINT GENERATED ALWAYS AS IDENTITY
);
CREATE INDEX idx_enquiries_mobile ON public.enquiries(mobile);
CREATE INDEX idx_enquiries_status ON public.enquiries(status);

CREATE TABLE public.follow_ups (
  id TEXT PRIMARY KEY,
  enquiry_id TEXT NOT NULL,
  student_id TEXT,
  prospect_name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  course_interest TEXT NOT NULL,
  due_date TEXT NOT NULL,
  due_time TEXT NOT NULL DEFAULT '',
  assigned_user TEXT NOT NULL DEFAULT '',
  template_name TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  response_notes TEXT,
  follow_up_stage NUMERIC,
  status TEXT NOT NULL DEFAULT 'Upcoming',
  completed_at TEXT,
  seq BIGINT GENERATED ALWAYS AS IDENTITY
);
CREATE INDEX idx_follow_ups_enquiry ON public.follow_ups(enquiry_id);

CREATE TABLE public.message_logs (
  id TEXT PRIMARY KEY,
  follow_up_id TEXT,
  enquiry_id TEXT,
  student_id TEXT,
  channel TEXT NOT NULL,
  recipient TEXT NOT NULL,
  template_name TEXT NOT NULL DEFAULT '',
  message_body TEXT NOT NULL DEFAULT '',
  scheduled_at TEXT NOT NULL,
  provider_status TEXT NOT NULL,
  provider_response TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  seq BIGINT GENERATED ALWAYS AS IDENTITY
);

CREATE TABLE public.students (
  id TEXT PRIMARY KEY,
  register_number TEXT NOT NULL,
  full_name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  email TEXT,
  shared_family_number BOOLEAN NOT NULL DEFAULT FALSE,
  address TEXT NOT NULL DEFAULT '',
  admission_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Active',
  enquiry_id TEXT,
  notes TEXT NOT NULL DEFAULT '',
  seq BIGINT GENERATED ALWAYS AS IDENTITY
);
CREATE INDEX idx_students_mobile ON public.students(mobile);

CREATE TABLE public.admissions (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  course_id TEXT NOT NULL,
  course_name TEXT NOT NULL,
  admission_date TEXT NOT NULL,
  course_fee NUMERIC NOT NULL DEFAULT 0,
  discount NUMERIC NOT NULL DEFAULT 0,
  total_payable NUMERIC NOT NULL DEFAULT 0,
  amount_paid NUMERIC NOT NULL DEFAULT 0,
  balance NUMERIC NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Active',
  enquiry_id TEXT,
  notes TEXT NOT NULL DEFAULT '',
  seq BIGINT GENERATED ALWAYS AS IDENTITY
);
CREATE INDEX idx_admissions_student ON public.admissions(student_id);

CREATE TABLE public.fee_payments (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  admission_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  register_number TEXT NOT NULL,
  amount NUMERIC NOT NULL,
  payment_date TEXT NOT NULL,
  payment_mode TEXT NOT NULL,
  receipt_number TEXT NOT NULL,
  reference_number TEXT NOT NULL DEFAULT '',
  remarks TEXT NOT NULL DEFAULT '',
  recorded_by TEXT NOT NULL DEFAULT '',
  seq BIGINT GENERATED ALWAYS AS IDENTITY
);
CREATE INDEX idx_fee_payments_admission ON public.fee_payments(admission_id);

CREATE TABLE public.staff (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  designation TEXT NOT NULL DEFAULT '',
  is_tutor BOOLEAN NOT NULL DEFAULT FALSE,
  mobile TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  address TEXT,
  joining_date TEXT NOT NULL,
  base_salary NUMERIC NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Active',
  photo_url TEXT,
  driving_license_number TEXT,
  driving_license_photo_url TEXT,
  driving_license_file_name TEXT,
  seq BIGINT GENERATED ALWAYS AS IDENTITY
);

CREATE TABLE public.staff_attendance (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL,
  staff_name TEXT NOT NULL,
  designation TEXT NOT NULL DEFAULT '',
  attendance_date TEXT NOT NULL,
  status TEXT NOT NULL,
  check_in TEXT NOT NULL DEFAULT '',
  check_out TEXT NOT NULL DEFAULT '',
  remarks TEXT NOT NULL DEFAULT '',
  seq BIGINT GENERATED ALWAYS AS IDENTITY
);
CREATE INDEX idx_staff_attendance_date ON public.staff_attendance(attendance_date);

CREATE TABLE public.payroll_payslips (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL,
  staff_name TEXT NOT NULL,
  designation TEXT NOT NULL DEFAULT '',
  period_month TEXT NOT NULL,
  base_salary NUMERIC NOT NULL DEFAULT 0,
  working_days NUMERIC NOT NULL DEFAULT 0,
  present_days NUMERIC NOT NULL DEFAULT 0,
  incentives NUMERIC NOT NULL DEFAULT 0,
  deductions NUMERIC NOT NULL DEFAULT 0,
  advances NUMERIC NOT NULL DEFAULT 0,
  net_payable NUMERIC NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Draft',
  approved_by TEXT,
  approved_at TEXT,
  seq BIGINT GENERATED ALWAYS AS IDENTITY
);

CREATE TABLE public.vehicles (
  id TEXT PRIMARY KEY,
  registration_number TEXT NOT NULL,
  model TEXT NOT NULL,
  vehicle_type TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Active',
  current_odometer NUMERIC NOT NULL DEFAULT 0,
  assigned_tutor_id TEXT,
  assigned_tutor_name TEXT NOT NULL DEFAULT '',
  insurance_expiry TEXT NOT NULL DEFAULT '',
  permit_expiry TEXT NOT NULL DEFAULT '',
  photo_url TEXT,
  rc_book_file_name TEXT,
  rc_book_url TEXT,
  seq BIGINT GENERATED ALWAYS AS IDENTITY
);

CREATE TABLE public.vehicle_logs (
  id TEXT PRIMARY KEY,
  vehicle_id TEXT NOT NULL,
  registration_number TEXT NOT NULL,
  model TEXT NOT NULL DEFAULT '',
  log_date TEXT NOT NULL,
  driver_staff_id TEXT NOT NULL DEFAULT '',
  driver_name TEXT NOT NULL DEFAULT '',
  start_odometer NUMERIC NOT NULL DEFAULT 0,
  end_odometer NUMERIC NOT NULL DEFAULT 0,
  distance_km NUMERIC NOT NULL DEFAULT 0,
  purpose TEXT NOT NULL DEFAULT '',
  fuel_liters NUMERIC NOT NULL DEFAULT 0,
  fuel_cost NUMERIC NOT NULL DEFAULT 0,
  maintenance_note TEXT NOT NULL DEFAULT '',
  remarks TEXT NOT NULL DEFAULT '',
  seq BIGINT GENERATED ALWAYS AS IDENTITY
);
CREATE INDEX idx_vehicle_logs_vehicle ON public.vehicle_logs(vehicle_id);

CREATE TABLE public.class_bookings (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  register_number TEXT NOT NULL,
  booking_date TEXT NOT NULL,
  time_slot TEXT NOT NULL,
  class_type TEXT NOT NULL,
  session_number NUMERIC NOT NULL,
  total_sessions_for_type NUMERIC NOT NULL DEFAULT 0,
  tutor_staff_id TEXT NOT NULL DEFAULT '',
  tutor_name TEXT NOT NULL DEFAULT '',
  vehicle_id TEXT,
  vehicle_label TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Scheduled',
  remarks TEXT NOT NULL DEFAULT '',
  history JSONB NOT NULL DEFAULT '[]'::jsonb,
  seq BIGINT GENERATED ALWAYS AS IDENTITY
);
CREATE INDEX idx_class_bookings_date_slot ON public.class_bookings(booking_date, time_slot);
CREATE INDEX idx_class_bookings_student ON public.class_bookings(student_id);

CREATE TABLE public.course_progress (
  student_id TEXT PRIMARY KEY,
  student_name TEXT NOT NULL,
  register_number TEXT NOT NULL,
  course_name TEXT NOT NULL DEFAULT '',
  theory_required NUMERIC NOT NULL DEFAULT 0,
  theory_completed NUMERIC NOT NULL DEFAULT 0,
  simulator_required NUMERIC NOT NULL DEFAULT 0,
  simulator_completed NUMERIC NOT NULL DEFAULT 0,
  onroad_required NUMERIC NOT NULL DEFAULT 0,
  onroad_completed NUMERIC NOT NULL DEFAULT 0,
  llr_status TEXT NOT NULL DEFAULT 'Not Applied',
  llr_number TEXT NOT NULL DEFAULT '',
  llr_date TEXT,
  llr_expiry_date TEXT,
  dl_status TEXT NOT NULL DEFAULT 'Not Eligible',
  dl_number TEXT NOT NULL DEFAULT '',
  dl_scheduled_date TEXT,
  dl_date TEXT,
  seq BIGINT GENERATED ALWAYS AS IDENTITY
);

CREATE TABLE public.documents (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  document_type TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL DEFAULT '',
  storage_path TEXT NOT NULL,
  uploaded_by TEXT NOT NULL DEFAULT '',
  uploaded_at TEXT NOT NULL,
  seq BIGINT GENERATED ALWAYS AS IDENTITY
);
CREATE INDEX idx_documents_student ON public.documents(student_id);

CREATE TABLE public.income_expenses (
  id TEXT PRIMARY KEY,
  transaction_type TEXT NOT NULL,
  category TEXT NOT NULL,
  amount NUMERIC NOT NULL,
  transaction_date TEXT NOT NULL,
  payment_mode TEXT NOT NULL,
  reference_number TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  fee_payment_id TEXT,
  created_by TEXT NOT NULL DEFAULT '',
  seq BIGINT GENERATED ALWAYS AS IDENTITY
);

CREATE TABLE public.audit_logs (
  id TEXT PRIMARY KEY,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  seq BIGINT GENERATED ALWAYS AS IDENTITY
);

-- Deny-all for anon/authenticated: RLS on, no policies. The service role bypasses RLS.
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminder_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follow_ups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fee_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_payslips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicle_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.income_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- Bulk load / apply functions
--
-- crm_load_all()          -> one jsonb object { table: [row, ...], ... } in a single round trip.
-- crm_apply_changes(jsonb) -> applies { table: { upserts: [row...], deletes: [pk...] } } in ONE
--                             transaction, so a business operation (e.g. admission = student +
--                             admission + payment + audit rows) is all-or-nothing.
-- Both only touch tables listed in crm_tables(); rows are matched to columns by name.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crm_tables()
RETURNS TABLE (tbl TEXT, pk TEXT, newest_first BOOLEAN)
LANGUAGE sql
IMMUTABLE
AS $$
  VALUES
    ('courses', 'id', FALSE),
    ('reminder_templates', 'id', FALSE),
    ('enquiries', 'id', TRUE),
    ('follow_ups', 'id', FALSE),
    ('message_logs', 'id', TRUE),
    ('students', 'id', TRUE),
    ('admissions', 'id', TRUE),
    ('fee_payments', 'id', TRUE),
    ('staff', 'id', FALSE),
    ('staff_attendance', 'id', FALSE),
    ('payroll_payslips', 'id', FALSE),
    ('vehicles', 'id', FALSE),
    ('vehicle_logs', 'id', TRUE),
    ('class_bookings', 'id', TRUE),
    ('course_progress', 'student_id', TRUE),
    ('documents', 'id', TRUE),
    ('income_expenses', 'id', TRUE),
    ('audit_logs', 'id', TRUE)
$$;

CREATE OR REPLACE FUNCTION public.crm_load_all()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  t RECORD;
  result JSONB := '{}'::jsonb;
  rows_json JSONB;
BEGIN
  FOR t IN SELECT * FROM public.crm_tables() LOOP
    EXECUTE format(
      'SELECT COALESCE(jsonb_agg(to_jsonb(r) - ''seq'' ORDER BY r.seq %s), ''[]''::jsonb) FROM public.%I r',
      CASE WHEN t.newest_first THEN 'DESC' ELSE 'ASC' END,
      t.tbl
    ) INTO rows_json;
    result := result || jsonb_build_object(t.tbl, rows_json);
  END LOOP;
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.crm_apply_changes(changes JSONB)
RETURNS VOID
LANGUAGE plpgsql
AS $$
DECLARE
  t RECORD;
  cols TEXT;
  set_list TEXT;
  upserts JSONB;
  deletes JSONB;
BEGIN
  FOR t IN SELECT * FROM public.crm_tables() LOOP
    CONTINUE WHEN NOT (changes ? t.tbl);

    deletes := COALESCE(changes -> t.tbl -> 'deletes', '[]'::jsonb);
    IF jsonb_array_length(deletes) > 0 THEN
      EXECUTE format(
        'DELETE FROM public.%I WHERE %I IN (SELECT jsonb_array_elements_text($1))',
        t.tbl, t.pk
      ) USING deletes;
    END IF;

    upserts := COALESCE(changes -> t.tbl -> 'upserts', '[]'::jsonb);
    IF jsonb_array_length(upserts) > 0 THEN
      SELECT
        string_agg(quote_ident(c.column_name), ', ' ORDER BY c.ordinal_position),
        string_agg(
          quote_ident(c.column_name) || ' = EXCLUDED.' || quote_ident(c.column_name),
          ', ' ORDER BY c.ordinal_position
        ) FILTER (WHERE c.column_name <> t.pk)
      INTO cols, set_list
      FROM information_schema.columns c
      WHERE c.table_schema = 'public' AND c.table_name = t.tbl AND c.column_name <> 'seq';

      EXECUTE format(
        'INSERT INTO public.%1$I (%2$s) SELECT %2$s FROM jsonb_populate_recordset(NULL::public.%1$I, $1) ON CONFLICT (%3$I) DO UPDATE SET %4$s',
        t.tbl, cols, t.pk, set_list
      ) USING upserts;
    END IF;
  END LOOP;
END;
$$;

-- Only the server (service role) may call these.
REVOKE ALL ON FUNCTION public.crm_tables() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.crm_load_all() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.crm_apply_changes(JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crm_tables() TO service_role;
GRANT EXECUTE ON FUNCTION public.crm_load_all() TO service_role;
GRANT EXECUTE ON FUNCTION public.crm_apply_changes(JSONB) TO service_role;

-- ---------------------------------------------------------------------------
-- Private storage bucket for vehicle/tutor photos, RC books and student documents.
-- Not public: files are only served through the authenticated /api/files route.
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('crm-files', 'crm-files', FALSE)
ON CONFLICT (id) DO NOTHING;
