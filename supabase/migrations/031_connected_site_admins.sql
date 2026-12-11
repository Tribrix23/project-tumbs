BEGIN;

CREATE TABLE IF NOT EXISTS public.connected_site_admins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  site_key text NOT NULL CHECK (site_key IN ('maintenance', 'equipment', 'clubs')),
  display_name text NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 120),
  email text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (auth_user_id, site_key)
);

REVOKE ALL ON public.connected_site_admins FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.connected_site_admins TO service_role;

-- Resolve a confirmed identity for the Super Admin's existing-account workflow.
CREATE OR REPLACE FUNCTION public.find_connected_site_identity(account_email text)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT id
  FROM auth.users
  WHERE lower(email) = lower(btrim(account_email))
    AND email_confirmed_at IS NOT NULL
    AND is_sso_user = false
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.find_connected_site_identity(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.find_connected_site_identity(text) TO service_role;

-- A signed-in user can check only their own assignment to the requested site.
CREATE OR REPLACE FUNCTION public.has_connected_site_admin_access(requested_site text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.connected_site_admins
    WHERE auth_user_id = (SELECT auth.uid())
      AND site_key = requested_site
      AND is_active
  );
$$;

REVOKE ALL ON FUNCTION public.has_connected_site_admin_access(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_connected_site_admin_access(text) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
