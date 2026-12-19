/*
# Create core schema for Smart Appointment Booking & Management System (Phase 1)

1. Purpose
This migration creates the foundational database for a multi-tenant
appointment booking platform. It supports three user roles
(customer, business administrator, service provider) plus a platform
administrator role, businesses with services and staff, staff
availability, and appointments with status tracking.

2. New Tables
- `profiles` (one per user; links to Supabase auth users)
  - `id` (uuid, primary key, matches the auth user id)
  - `full_name` (text)
  - `phone` (text)
  - `role` (enum: customer, business_admin, provider, platform_admin; default customer)
  - `avatar_url` (text)
  - `created_at`, `updated_at` (timestamps)

- `businesses` (registered businesses on the platform)
  - `owner_id` (references profiles; defaults to the authenticated user)
  - name, description, category, contact info, address, city, country,
    logo/cover URLs, is_active flag, timestamps.

- `services` (bookable services offered by a business)
  - business_id, name, description, duration_minutes, price,
    buffer_minutes, is_active, timestamps.

- `providers` (service provider profiles within a business)
  - business_id, optional linked user_id, display_name, title,
    is_active, timestamps.

- `provider_services` (which providers can deliver which services)
  - composite key (provider_id, service_id).

- `provider_availability` (weekly recurring availability)
  - provider_id, day_of_week (0-6), start_time, end_time; unique per
    provider/day/start.

- `provider_time_off` (blocked dates per provider)
  - provider_id, date, reason; unique per provider/date.

- `appointments` (customer bookings)
  - business_id, service_id, provider_id, customer_id,
    reference (unique human-friendly code), status enum
    (pending, confirmed, checked_in, in_progress, completed,
    cancelled, no_show, rescheduled), starts_at, ends_at, notes,
    timestamps.

- `appointment_history` (audit trail of status changes)
  - appointment_id, changed_by, old_status, new_status, note, created_at.

3. Indexes
- businesses: owner_id, category, city
- services: business_id
- providers: business_id, user_id
- provider_services: service_id
- provider_availability: provider_id
- provider_time_off: (provider_id, date)
- appointments: business_id, customer_id, provider_id, starts_at, status
- appointment_history: appointment_id

4. Security
- Row Level Security enabled on every table.
- Public marketplace reads: anyone (including logged-out visitors) can
  view active businesses, their services, providers, and which services
  a provider offers. Hidden rows stay private.
- profiles: each authenticated user can read/update only their own row.
- businesses: only the owner manages; everyone reads active ones.
- services/providers/availability/time_off/provider_services: the owning
  business administrator manages them; everyone reads active ones.
- appointments: customers see and create only their own; business
  administrators manage appointments for businesses they own; service
  providers see appointments assigned to them.
- appointment_history: readable by the appointment's customer, the
  business owner, or the assigned provider; rows written only by the
  status-change trigger.
- Privileges granted explicitly to anon, authenticated, and
  service_role.

5. Important Notes
- Idempotent and safe to re-run; no destructive operations.
- `handle_new_user` trigger creates the profile for each new auth user
  and copies the chosen role from signup metadata.
- `record_appointment_status_change` trigger writes an audit row on
  every status change.
- `generate_booking_reference` trigger assigns a human-friendly
  reference (e.g. AB-4F9K2Q) when a booking is created with the default.
- Double-booking prevention: an exclusion constraint (btree_gist) blocks
  overlapping non-cancelled bookings for the same provider, even under
  concurrent inserts.
*/

-- ============ EXTENSIONS ============
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ============ ENUM TYPES ============
DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('customer', 'business_admin', 'provider', 'platform_admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.appointment_status AS ENUM (
    'pending', 'confirmed', 'checked_in', 'in_progress',
    'completed', 'cancelled', 'no_show', 'rescheduled'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============ TABLES ============
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  phone text,
  role public.user_role NOT NULL DEFAULT 'customer',
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.businesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'other',
  phone text,
  email text,
  website text,
  address text,
  city text,
  country text,
  logo_url text,
  cover_url text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  duration_minutes integer NOT NULL DEFAULT 30 CHECK (duration_minutes > 0),
  price numeric(12,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  buffer_minutes integer NOT NULL DEFAULT 0 CHECK (buffer_minutes >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.providers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  display_name text NOT NULL,
  title text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.provider_services (
  provider_id uuid NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  PRIMARY KEY (provider_id, service_id)
);

CREATE TABLE IF NOT EXISTS public.provider_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id uuid NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
  day_of_week integer NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time time NOT NULL,
  end_time time NOT NULL CHECK (end_time > start_time),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider_id, day_of_week, start_time)
);

CREATE TABLE IF NOT EXISTS public.provider_time_off (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id uuid NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
  date date NOT NULL,
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider_id, date)
);

CREATE TABLE IF NOT EXISTS public.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE RESTRICT,
  provider_id uuid NOT NULL REFERENCES public.providers(id) ON DELETE RESTRICT,
  customer_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  reference text NOT NULL DEFAULT 'ab-' || gen_random_uuid()::text,
  status public.appointment_status NOT NULL DEFAULT 'pending',
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (reference),
  CHECK (ends_at > starts_at)
);

-- Double-booking prevention: an overlapping appointment for the same
-- provider is rejected at the database level (concurrency-safe).
ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_no_double_booking;
ALTER TABLE public.appointments
  ADD CONSTRAINT appointments_no_double_booking
  EXCLUDE USING gist (
    provider_id WITH =,
    tstzrange(starts_at, ends_at) WITH &&
  ) WHERE (status NOT IN ('cancelled', 'no_show', 'rescheduled'));

CREATE TABLE IF NOT EXISTS public.appointment_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  changed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  old_status public.appointment_status,
  new_status public.appointment_status NOT NULL,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============ INDEXES ============
CREATE INDEX IF NOT EXISTS idx_businesses_owner ON public.businesses(owner_id);
CREATE INDEX IF NOT EXISTS idx_businesses_category ON public.businesses(category);
CREATE INDEX IF NOT EXISTS idx_businesses_city ON public.businesses(city);
CREATE INDEX IF NOT EXISTS idx_services_business ON public.services(business_id);
CREATE INDEX IF NOT EXISTS idx_providers_business ON public.providers(business_id);
CREATE INDEX IF NOT EXISTS idx_providers_user ON public.providers(user_id);
CREATE INDEX IF NOT EXISTS idx_provider_services_service ON public.provider_services(service_id);
CREATE INDEX IF NOT EXISTS idx_provider_availability_provider ON public.provider_availability(provider_id);
CREATE INDEX IF NOT EXISTS idx_provider_time_off_provider_date ON public.provider_time_off(provider_id, date);
CREATE INDEX IF NOT EXISTS idx_appointments_business ON public.appointments(business_id);
CREATE INDEX IF NOT EXISTS idx_appointments_customer ON public.appointments(customer_id);
CREATE INDEX IF NOT EXISTS idx_appointments_provider ON public.appointments(provider_id);
CREATE INDEX IF NOT EXISTS idx_appointments_starts_at ON public.appointments(starts_at);
CREATE INDEX IF NOT EXISTS idx_appointments_status ON public.appointments(status);
CREATE INDEX IF NOT EXISTS idx_appointment_history_appointment ON public.appointment_history(appointment_id);

-- ============ HELPER FUNCTIONS ============

-- Keeps profiles in sync with auth.users; copies chosen role and name
-- from signup metadata (set by the app during sign-up).
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    COALESCE((NEW.raw_user_meta_data->>'role')::public.user_role, 'customer')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Records every appointment status change into appointment_history.
CREATE OR REPLACE FUNCTION public.record_appointment_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.appointment_history (appointment_id, changed_by, old_status, new_status)
    VALUES (NEW.id, auth.uid(), OLD.status, NEW.status);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_appointment_status_change ON public.appointments;
CREATE TRIGGER on_appointment_status_change
  AFTER UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.record_appointment_status_change();

-- Human-friendly booking reference, e.g. AB-4F9K2Q. The default column
-- value marks a client-supplied "generate it" case with an 'ab-' prefix.
CREATE OR REPLACE FUNCTION public.generate_booking_reference()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  chars text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  ref text;
  attempts int := 0;
BEGIN
  IF NEW.reference IS NOT NULL AND NEW.reference NOT LIKE 'ab-%' THEN
    RETURN NEW;
  END IF;
  LOOP
    ref := 'AB-' || substr(array_to_string(ARRAY(
      SELECT substr(chars, floor(random() * length(chars) + 1)::int, 1)
      FROM generate_series(1, 6)
    ), ''), 1, 6);
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.appointments WHERE reference = ref) OR attempts > 20;
    attempts := attempts + 1;
  END LOOP;
  NEW.reference := ref;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_appointment_created ON public.appointments;
CREATE TRIGGER on_appointment_created
  BEFORE INSERT ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.generate_booking_reference();

-- updated_at maintenance for tables that carry the column.
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS touch_profiles ON public.profiles;
CREATE TRIGGER touch_profiles BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS touch_businesses ON public.businesses;
CREATE TRIGGER touch_businesses BEFORE UPDATE ON public.businesses
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS touch_services ON public.services;
CREATE TRIGGER touch_services BEFORE UPDATE ON public.services
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS touch_providers ON public.providers;
CREATE TRIGGER touch_providers BEFORE UPDATE ON public.providers
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS touch_appointments ON public.appointments;
CREATE TRIGGER touch_appointments BEFORE UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ============ ROW LEVEL SECURITY ============
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.provider_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.provider_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.provider_time_off ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointment_history ENABLE ROW LEVEL SECURITY;

-- -------- profiles --------
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- -------- businesses --------
DROP POLICY IF EXISTS "Anyone can view active businesses" ON public.businesses;
CREATE POLICY "Anyone can view active businesses"
  ON public.businesses FOR SELECT
  TO anon, authenticated
  USING (
    is_active = true
    OR owner_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'platform_admin'
    )
  );

DROP POLICY IF EXISTS "Business admins create own businesses" ON public.businesses;
CREATE POLICY "Business admins create own businesses"
  ON public.businesses FOR INSERT
  TO authenticated
  WITH CHECK (
    owner_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role IN ('business_admin', 'platform_admin')
    )
  );

DROP POLICY IF EXISTS "Business admins update own businesses" ON public.businesses;
CREATE POLICY "Business admins update own businesses"
  ON public.businesses FOR UPDATE
  TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Business admins delete own businesses" ON public.businesses;
CREATE POLICY "Business admins delete own businesses"
  ON public.businesses FOR DELETE
  TO authenticated
  USING (owner_id = auth.uid());

-- -------- services --------
DROP POLICY IF EXISTS "Anyone can view active services" ON public.services;
CREATE POLICY "Anyone can view active services"
  ON public.services FOR SELECT
  TO anon, authenticated
  USING (
    is_active = true
    OR EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_id AND b.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Business admins create own services" ON public.services;
CREATE POLICY "Business admins create own services"
  ON public.services FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_id AND b.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Business admins update own services" ON public.services;
CREATE POLICY "Business admins update own services"
  ON public.services FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_id AND b.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_id AND b.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Business admins delete own services" ON public.services;
CREATE POLICY "Business admins delete own services"
  ON public.services FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_id AND b.owner_id = auth.uid()
    )
  );

-- -------- providers --------
DROP POLICY IF EXISTS "Anyone can view active providers" ON public.providers;
CREATE POLICY "Anyone can view active providers"
  ON public.providers FOR SELECT
  TO anon, authenticated
  USING (
    is_active = true
    OR user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_id AND b.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Business admins create providers" ON public.providers;
CREATE POLICY "Business admins create providers"
  ON public.providers FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_id AND b.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Business admins update own providers" ON public.providers;
CREATE POLICY "Business admins update own providers"
  ON public.providers FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_id AND b.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_id AND b.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Business admins delete own providers" ON public.providers;
CREATE POLICY "Business admins delete own providers"
  ON public.providers FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_id AND b.owner_id = auth.uid()
    )
  );

-- -------- provider_services --------
DROP POLICY IF EXISTS "Anyone can view provider services" ON public.provider_services;
CREATE POLICY "Anyone can view provider services"
  ON public.provider_services FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Business admins manage provider services" ON public.provider_services;
CREATE POLICY "Business admins manage provider services"
  ON public.provider_services FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.providers pr
      JOIN public.businesses b ON b.id = pr.business_id
      WHERE pr.id = provider_id AND b.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Business admins delete provider services" ON public.provider_services;
CREATE POLICY "Business admins delete provider services"
  ON public.provider_services FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.providers pr
      JOIN public.businesses b ON b.id = pr.business_id
      WHERE pr.id = provider_id AND b.owner_id = auth.uid()
    )
  );

-- -------- provider_availability --------
DROP POLICY IF EXISTS "Anyone can view availability" ON public.provider_availability;
CREATE POLICY "Anyone can view availability"
  ON public.provider_availability FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Business admins create availability" ON public.provider_availability;
CREATE POLICY "Business admins create availability"
  ON public.provider_availability FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.providers pr
      JOIN public.businesses b ON b.id = pr.business_id
      WHERE pr.id = provider_id AND b.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Business admins update availability" ON public.provider_availability;
CREATE POLICY "Business admins update availability"
  ON public.provider_availability FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.providers pr
      JOIN public.businesses b ON b.id = pr.business_id
      WHERE pr.id = provider_id AND b.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.providers pr
      JOIN public.businesses b ON b.id = pr.business_id
      WHERE pr.id = provider_id AND b.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Business admins delete availability" ON public.provider_availability;
CREATE POLICY "Business admins delete availability"
  ON public.provider_availability FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.providers pr
      JOIN public.businesses b ON b.id = pr.business_id
      WHERE pr.id = provider_id AND b.owner_id = auth.uid()
    )
  );

-- -------- provider_time_off --------
DROP POLICY IF EXISTS "Anyone can view time off" ON public.provider_time_off;
CREATE POLICY "Anyone can view time off"
  ON public.provider_time_off FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Business admins create time off" ON public.provider_time_off;
CREATE POLICY "Business admins create time off"
  ON public.provider_time_off FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.providers pr
      JOIN public.businesses b ON b.id = pr.business_id
      WHERE pr.id = provider_id AND b.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Business admins delete time off" ON public.provider_time_off;
CREATE POLICY "Business admins delete time off"
  ON public.provider_time_off FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.providers pr
      JOIN public.businesses b ON b.id = pr.business_id
      WHERE pr.id = provider_id AND b.owner_id = auth.uid()
    )
  );

-- -------- appointments --------
DROP POLICY IF EXISTS "Participants view appointments" ON public.appointments;
CREATE POLICY "Participants view appointments"
  ON public.appointments FOR SELECT
  TO authenticated
  USING (
    customer_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_id AND b.owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.providers pr
      WHERE pr.id = provider_id AND pr.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Customers create own appointments" ON public.appointments;
CREATE POLICY "Customers create own appointments"
  ON public.appointments FOR INSERT
  TO authenticated
  WITH CHECK (
    customer_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.services s WHERE s.id = service_id AND s.is_active)
    AND EXISTS (
      SELECT 1 FROM public.providers pr
      JOIN public.businesses b ON b.id = pr.business_id
      WHERE pr.id = provider_id AND b.id = business_id AND pr.is_active AND b.is_active
    )
  );

DROP POLICY IF EXISTS "Participants update appointments" ON public.appointments;
CREATE POLICY "Participants update appointments"
  ON public.appointments FOR UPDATE
  TO authenticated
  USING (
    customer_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_id AND b.owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.providers pr
      WHERE pr.id = provider_id AND pr.user_id = auth.uid()
    )
  )
  WITH CHECK (
    customer_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_id AND b.owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.providers pr
      WHERE pr.id = provider_id AND pr.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Business admins delete appointments" ON public.appointments;
CREATE POLICY "Business admins delete appointments"
  ON public.appointments FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_id AND b.owner_id = auth.uid()
    )
  );

-- -------- appointment_history --------
DROP POLICY IF EXISTS "Participants view appointment history" ON public.appointment_history;
CREATE POLICY "Participants view appointment history"
  ON public.appointment_history FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.appointments a
      WHERE a.id = appointment_id
      AND (
        a.customer_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.businesses b
          WHERE b.id = a.business_id AND b.owner_id = auth.uid()
        )
        OR EXISTS (
          SELECT 1 FROM public.providers pr
          WHERE pr.id = a.provider_id AND pr.user_id = auth.uid()
        )
      )
    )
  );

-- ============ PRIVILEGES ============
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE ON public.profiles TO authenticated;
GRANT SELECT ON public.businesses TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.businesses TO authenticated;
GRANT SELECT ON public.services TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.services TO authenticated;
GRANT SELECT ON public.providers TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.providers TO authenticated;
GRANT SELECT ON public.provider_services TO anon, authenticated;
GRANT INSERT, DELETE ON public.provider_services TO authenticated;
GRANT SELECT ON public.provider_availability TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.provider_availability TO authenticated;
GRANT SELECT ON public.provider_time_off TO anon, authenticated;
GRANT INSERT, DELETE ON public.provider_time_off TO authenticated;
GRANT SELECT ON public.appointments TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.appointments TO authenticated;
GRANT SELECT ON public.appointment_history TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.businesses TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.services TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.providers TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.provider_services TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.provider_availability TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.provider_time_off TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.appointments TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.appointment_history TO service_role;
