BEGIN;

CREATE TABLE IF NOT EXISTS public.school_profile (
  id text PRIMARY KEY DEFAULT 'jdjs' CHECK (id = 'jdjs'),
  name text NOT NULL,
  address text,
  email text,
  phone text,
  website text,
  institutional_details text
);

INSERT INTO public.school_profile (id, name)
VALUES ('jdjs', 'JDJS University')
ON CONFLICT (id) DO NOTHING;

-- Colleges and programs come directly from the existing public.courses catalog.
CREATE TABLE IF NOT EXISTS public.school_buildings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  code text UNIQUE NOT NULL,
  location text,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.school_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id uuid NOT NULL REFERENCES public.school_buildings(id),
  name text NOT NULL,
  code text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('Classroom', 'Laboratory', 'Office', 'Event venue', 'Other')),
  capacity integer CHECK (capacity >= 0),
  is_active boolean NOT NULL DEFAULT true,
  UNIQUE (building_id, code)
);

CREATE TABLE IF NOT EXISTS public.school_academic_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academic_year text NOT NULL,
  term text NOT NULL CHECK (term IN ('First semester', 'Second semester', 'Midyear')),
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  status text NOT NULL DEFAULT 'Planned' CHECK (status IN ('Planned', 'Active', 'Closed')),
  calendar_notes text,
  CHECK (starts_on <= ends_on),
  UNIQUE (academic_year, term)
);

CREATE TABLE IF NOT EXISTS public.school_calendar_dates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  period_id uuid REFERENCES public.school_academic_periods(id),
  kind text NOT NULL CHECK (kind IN ('Holiday', 'Institutional event', 'Deadline', 'Other')),
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  notes text,
  CHECK (starts_on <= ends_on)
);

CREATE TABLE IF NOT EXISTS public.school_organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  kind text NOT NULL CHECK (kind IN ('Student club', 'Student organization', 'Student council')),
  contact_email text,
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Recognized', 'Inactive'))
);

CREATE TABLE IF NOT EXISTS public.school_personnel (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text UNIQUE NOT NULL,
  room_id uuid REFERENCES public.school_rooms(id),
  assignment text NOT NULL CHECK (assignment IN ('Department head', 'Custodian', 'Authorized personnel')),
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.school_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  area text NOT NULL CHECK (area IN ('Maintenance', 'Equipment borrowing', 'Club events', 'School-wide')),
  effective_on date,
  policy_text text NOT NULL,
  status text NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Active', 'Archived')),
  CHECK (status <> 'Active' OR effective_on IS NOT NULL)
);

-- API access uses the server's service role. This migration leaves RLS settings as they are.
REVOKE ALL ON public.school_profile,
  public.school_buildings, public.school_rooms, public.school_academic_periods, public.school_calendar_dates,
  public.school_organizations, public.school_personnel, public.school_policies
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.school_profile,
  public.school_buildings, public.school_rooms, public.school_academic_periods, public.school_calendar_dates,
  public.school_organizations, public.school_personnel, public.school_policies, public.courses
  TO service_role;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.courses FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.faculty_users FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON public.faculty_users TO service_role;

COMMIT;
