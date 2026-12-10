BEGIN;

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

REVOKE ALL ON public.school_academic_periods FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.school_academic_periods TO service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
