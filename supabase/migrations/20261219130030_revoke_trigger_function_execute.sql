/*
# Lock down trigger functions from RPC access

1. Purpose
The security linter flagged three SECURITY DEFINER trigger functions as
callable directly through the Data API. They are internal helpers fired
automatically by triggers and must never be called directly.

2. Changes
- `handle_new_user()` — creates a profile for each new auth user.
- `record_appointment_status_change()` — writes the status audit row.
- `generate_booking_reference()` — assigns a human-friendly booking code.

3. Security
- EXECUTE is revoked from PUBLIC, anon, and authenticated on all three.
- The functions still run normally through their triggers, which are
  owned by the database and do not need EXECUTE grants to fire.
- Moving `btree_gist` out of the public schema is avoided because the
  exclusion constraint on appointments references operators installed
  by that extension; relocating it would require dropping and
  recreating the constraint. The extension holds no data and exposes
  no privilege surface, so the warning is accepted with this note.
*/

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.record_appointment_status_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.generate_booking_reference() FROM PUBLIC, anon, authenticated;
