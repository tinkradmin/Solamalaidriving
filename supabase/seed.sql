-- Seed baseline data for Solamalai Driving School CRM (Madurai Main · TN 58)
--
-- Only the role definitions live here. The school profile, course catalogue and reminder
-- templates are installed automatically by the app on first load (src/lib/data/supabase-db.ts,
-- from src/lib/data/seed-data.ts), so there is a single source of truth for them.
--
-- Create the first admin by hand (see README / deployment notes):
--   1. Supabase Dashboard -> Authentication -> Users -> Add user (email + password, auto-confirm)
--   2. INSERT INTO public.users_profile (id, email, full_name, role)
--      VALUES ('<that user id>', '<email>', '<full name>', 'admin');

INSERT INTO public.roles_permissions (role_name, description, permissions)
VALUES
  ('admin', 'Full administrative access across enquiries, admissions, classes, payroll, vehicles, finance, reports, and settings.', '{"enquiries": true, "admissions": true, "classes": true, "tracking": true, "staff": true, "payroll_edit": true, "vehicles": true, "finance": true, "settings": true, "audit": true}'::jsonb),
  ('manager', 'Operational view of vehicle running logs, staff attendance/payroll, student admissions/fees, and monthly operational summaries.', '{"enquiries": false, "admissions_view": true, "fees_collect": true, "classes_view": true, "tracking_view": true, "staff_attendance": true, "payroll_view": true, "vehicles": true, "finance": false, "settings": false, "audit": false}'::jsonb)
ON CONFLICT (role_name) DO NOTHING;
