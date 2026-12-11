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

INSERT INTO public.school_profile (id, name, institutional_details)
VALUES (
  'jdjs',
  'JDJS University',
  'JDJS University operates a single main campus with undergraduate teaching, research, and student facilities. Learn. Grow. Achieve. Together.'
)
ON CONFLICT (id) DO NOTHING;

REVOKE ALL ON public.school_profile FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.school_profile TO service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
