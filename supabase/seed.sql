-- Seed baseline data for Solamalai Driving School CRM (Madurai Main · TN 58)

INSERT INTO public.roles_permissions (role_name, description, permissions)
VALUES
  ('admin', 'Full administrative access across enquiries, admissions, classes, payroll, vehicles, finance, reports, and settings.', '{"enquiries": true, "admissions": true, "classes": true, "tracking": true, "staff": true, "payroll_edit": true, "vehicles": true, "finance": true, "settings": true, "audit": true}'::jsonb),
  ('manager', 'Operational view of vehicle running logs, staff attendance/payroll, student admissions/fees, and monthly operational summaries.', '{"enquiries": false, "admissions_view": true, "fees_collect": true, "classes_view": true, "tracking_view": true, "staff_attendance": true, "payroll_view": true, "vehicles": true, "finance": false, "settings": false, "audit": false}'::jsonb)
ON CONFLICT (role_name) DO NOTHING;

INSERT INTO public.school_settings (
  id, school_name, branch_name, rto_code, phone, address, working_hours,
  default_theory_count, default_simulator_count, default_onroad_count
)
VALUES (
  1, 'Solamalai Driving School', 'Madurai Main', 'TN 58', '+91 94430 11200',
  'Bypass Road, Madurai Main, Tamil Nadu 625010', '06:30 AM - 08:00 PM', 3, 6, 10
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.courses (code, name, fee_amount, theory_sessions, simulator_sessions, onroad_sessions, is_popular)
VALUES
  ('LMV', 'LMV Car', 8500.00, 3, 6, 10, FALSE),
  ('COMBO', '2W + LMV Combo', 10500.00, 3, 6, 10, TRUE),
  ('2W', 'Two-wheeler', 4500.00, 3, 6, 10, FALSE)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.reminder_templates (name, channel, trigger_offset_hours, body)
VALUES
  ('Enquiry Follow-up', 'whatsapp', 0, 'Vanakkam {{name}}, greetings from Solamalai Driving School (Madurai Main). Following up on your {{course}} enquiry. Call us at +91 94430 11200 to confirm your batch.'),
  ('Next-day Class Reminder', 'sms', -16, 'Reminder: Your {{class_type}} driving session is scheduled tomorrow at {{time_slot}} with {{tutor}}. Please carry your LLR copy.'),
  ('Fee Balance Reminder', 'whatsapp', 0, 'Dear {{name}}, a balance of Rs. {{balance}} is pending for your {{course}} admission (Reg: {{register_number}}). Pay via UPI or at the Madurai Main desk.')
ON CONFLICT (name) DO NOTHING;
