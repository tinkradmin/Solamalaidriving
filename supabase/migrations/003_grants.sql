-- Explicit table privileges (least privilege).
--
-- New Supabase projects no longer expose tables created by migrations to the API roles by default:
-- anon / authenticated / service_role start with no SELECT/INSERT/UPDATE/DELETE. Grant exactly
-- what the app needs.
--
-- The Next.js server reads/writes ALL business data with the service role (permission checks live
-- in src/lib/auth/rbac.ts). Only `users_profile` is touched with a signed-in user's own session
-- (login, middleware and session lookup), so that is the only table `authenticated` gets, and RLS
-- policies still limit it to the user's own row (admins: all rows).
--
-- Add a GRANT here for any future table the browser/anon key must reach. Do not grant business
-- tables to anon/authenticated.

GRANT USAGE ON SCHEMA public TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;

GRANT SELECT, UPDATE ON public.users_profile TO authenticated;
