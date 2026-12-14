-- Apply ONLY to JDJS, after connected_site_accounts_without_auth.sql.
BEGIN;
CREATE TABLE IF NOT EXISTS public.connected_password_change_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.connected_site_admins(id),
  request_key text NOT NULL,
  reason text NOT NULL CHECK (length(reason) BETWEEN 1 AND 1000),
  identity_version text NOT NULL,
  password_fingerprint text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','expired','completed')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL DEFAULT clock_timestamp() + interval '24 hours',
  decided_by text REFERENCES public.faculty_users(id),
  decided_at timestamptz,
  decision_reason text,
  approval_nonce uuid,
  code_digest text,
  code_expires_at timestamptz,
  code_sent_at timestamptz,
  code_window_at timestamptz,
  code_count integer NOT NULL DEFAULT 0,
  code_attempts integer NOT NULL DEFAULT 0,
  completed_at timestamptz,
  completion_key text,
  completion_digest text,
  UNIQUE(account_id, request_key)
);
CREATE UNIQUE INDEX IF NOT EXISTS connected_password_one_active
  ON public.connected_password_change_requests(account_id) WHERE status IN ('pending','approved');
CREATE TABLE IF NOT EXISTS public.connected_password_change_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.connected_password_change_requests(id),
  account_id uuid NOT NULL REFERENCES public.connected_site_admins(id),
  actor_id text NOT NULL,
  actor_type text NOT NULL CHECK (actor_type IN ('super-admin','connected-account')),
  action text NOT NULL CHECK (action IN ('requested','approved','rejected','completed')),
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS connected_password_audit_time ON public.connected_password_change_audit(created_at DESC);
ALTER TABLE public.connected_password_change_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connected_password_change_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.connected_password_change_requests, public.connected_password_change_audit FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.connected_password_change_requests, public.connected_password_change_audit TO service_role;

-- All mutations lock the account first, then the request. This also serializes
-- against ordinary account updates, with the identity rechecked under the lock.
CREATE OR REPLACE FUNCTION public.connected_password_change(
  p_action text, p_account uuid DEFAULT NULL, p_request uuid DEFAULT NULL,
  p_identity text DEFAULT NULL, p_fingerprint text DEFAULT NULL, p_updated timestamptz DEFAULT NULL,
  p_key text DEFAULT NULL, p_reason text DEFAULT NULL, p_actor text DEFAULT NULL,
  p_nonce uuid DEFAULT NULL, p_code_digest text DEFAULT NULL,
  p_new_hash text DEFAULT NULL, p_completion_digest text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  a public.connected_site_admins%ROWTYPE;
  r public.connected_password_change_requests%ROWTYPE;
  stamp timestamptz := clock_timestamp();
  target uuid;
BEGIN
  IF p_action NOT IN ('request','approve','reject','code','complete') OR p_action IS NULL THEN
    RETURN jsonb_build_object('error','INVALID_ACTION');
  END IF;
  IF p_action IN ('approve','reject') THEN
    -- Database defense as well as the authenticated faculty API check.
    PERFORM 1 FROM public.faculty_users WHERE id = p_actor AND is_active
      AND NOT must_change_password AND lower(btrim(role)) IN ('super administrator','super admin','superadmin') FOR SHARE;
    IF NOT FOUND THEN RETURN jsonb_build_object('error','FORBIDDEN'); END IF;
    SELECT account_id INTO target FROM public.connected_password_change_requests WHERE id = p_request;
  ELSE target := p_account;
  END IF;
  SELECT * INTO a FROM public.connected_site_admins WHERE id = target AND site_key = 'clubs' FOR UPDATE;
  IF NOT FOUND OR NOT a.is_active OR a.password_hash IS NULL THEN RETURN jsonb_build_object('error','INVALID_IDENTITY'); END IF;
  stamp := clock_timestamp();

  IF p_action = 'request' THEN
    IF p_identity IS NULL OR p_fingerprint IS DISTINCT FROM encode(sha256(convert_to(a.password_hash,'UTF8')),'hex')
      OR p_updated IS DISTINCT FROM a.updated_at THEN RETURN jsonb_build_object('error','INVALID_IDENTITY'); END IF;
    IF p_key IS NULL OR p_key !~ '^[0-9a-f]{64}$' OR p_reason IS NULL OR length(p_reason) NOT BETWEEN 1 AND 1000 THEN
      RETURN jsonb_build_object('error','INVALID_REQUEST');
    END IF;
    SELECT * INTO r FROM public.connected_password_change_requests WHERE account_id = a.id AND request_key = p_key FOR UPDATE;
    IF FOUND THEN
      IF r.reason IS DISTINCT FROM p_reason THEN RETURN jsonb_build_object('error','IDEMPOTENCY_CONFLICT'); END IF;
      RETURN jsonb_build_object('request',to_jsonb(r),'replayed',true);
    END IF;
    UPDATE public.connected_password_change_requests SET status = 'expired', code_digest = NULL
      WHERE account_id = a.id AND status IN ('pending','approved') AND (expires_at <= stamp
        OR password_fingerprint <> p_fingerprint OR identity_version <> p_identity);
    IF EXISTS (SELECT 1 FROM public.connected_password_change_requests WHERE account_id = a.id AND status IN ('pending','approved')) THEN
      RETURN jsonb_build_object('error','ACTIVE_REQUEST_EXISTS');
    END IF;
    IF (SELECT count(*) FROM public.connected_password_change_requests WHERE account_id = a.id AND created_at > stamp - interval '24 hours') >= 5 THEN
      RETURN jsonb_build_object('error','RATE_LIMITED');
    END IF;
    INSERT INTO public.connected_password_change_requests(account_id,request_key,reason,identity_version,password_fingerprint)
      VALUES(a.id,p_key,p_reason,p_identity,p_fingerprint) RETURNING * INTO r;
    INSERT INTO public.connected_password_change_audit(request_id,account_id,actor_id,actor_type,action,reason)
      VALUES(r.id,a.id,a.id::text,'connected-account','requested',p_reason);
    RETURN jsonb_build_object('request',to_jsonb(r),'replayed',false);
  END IF;

  SELECT * INTO r FROM public.connected_password_change_requests WHERE id = p_request AND account_id = a.id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','NOT_FOUND'); END IF;
  stamp := clock_timestamp();
  -- A consumed capability cannot write twice. Only an exact, authenticated retry
  -- of the original completion receives the original outcome after revocation.
  IF p_action = 'complete' AND r.status = 'completed' THEN
    IF r.identity_version = p_identity AND r.completion_key = p_key AND r.completion_digest = p_completion_digest
      AND r.completed_at > stamp - interval '1 hour' THEN
      RETURN jsonb_build_object('request',to_jsonb(r),'replayed',true);
    END IF;
    RETURN jsonb_build_object('error','APPROVAL_CONSUMED');
  END IF;
  IF r.status IN ('pending','approved') AND (r.expires_at <= stamp
    OR r.password_fingerprint IS DISTINCT FROM encode(sha256(convert_to(a.password_hash,'UTF8')),'hex')) THEN
    UPDATE public.connected_password_change_requests SET status = 'expired', code_digest = NULL WHERE id = r.id;
    RETURN jsonb_build_object('error','REQUEST_EXPIRED');
  END IF;
  IF p_action IN ('approve','reject') THEN
    IF p_reason IS NULL OR length(p_reason) NOT BETWEEN 1 AND 1000 THEN RETURN jsonb_build_object('error','INVALID_REQUEST'); END IF;
    IF r.status <> 'pending' THEN
      IF r.decided_by = p_actor AND r.decision_reason = p_reason AND r.status = (CASE WHEN p_action = 'approve' THEN 'approved' ELSE 'rejected' END) THEN
        RETURN jsonb_build_object('request',to_jsonb(r),'replayed',true);
      END IF;
      RETURN jsonb_build_object('error','ALREADY_DECIDED');
    END IF;
    UPDATE public.connected_password_change_requests SET
      status = CASE WHEN p_action = 'approve' THEN 'approved' ELSE 'rejected' END,
      decided_by = p_actor, decided_at = stamp, decision_reason = p_reason,
      approval_nonce = CASE WHEN p_action = 'approve' THEN gen_random_uuid() ELSE NULL END,
      expires_at = CASE WHEN p_action = 'approve' THEN stamp + interval '15 minutes' ELSE expires_at END
      WHERE id = r.id RETURNING * INTO r;
    INSERT INTO public.connected_password_change_audit(request_id,account_id,actor_id,actor_type,action,reason)
      VALUES(r.id,a.id,p_actor,'super-admin',r.status,p_reason);
    RETURN jsonb_build_object('request',to_jsonb(r));
  END IF;
  IF r.identity_version IS DISTINCT FROM p_identity OR p_fingerprint IS DISTINCT FROM encode(sha256(convert_to(a.password_hash,'UTF8')),'hex')
    OR p_updated IS DISTINCT FROM a.updated_at THEN RETURN jsonb_build_object('error','INVALID_IDENTITY'); END IF;
  IF r.status <> 'approved' OR r.approval_nonce IS DISTINCT FROM p_nonce OR p_nonce IS NULL THEN
    RETURN jsonb_build_object('error','APPROVAL_REQUIRED');
  END IF;
  IF p_action = 'code' THEN
    IF p_code_digest IS NULL OR p_code_digest !~ '^[0-9a-f]{64}$' THEN RETURN jsonb_build_object('error','INVALID_REQUEST'); END IF;
    IF r.code_sent_at > stamp - interval '1 minute' OR (r.code_window_at > stamp - interval '15 minutes' AND r.code_count >= 3) THEN
      RETURN jsonb_build_object('error','RATE_LIMITED');
    END IF;
    UPDATE public.connected_password_change_requests SET code_digest = p_code_digest,
      code_expires_at = LEAST(stamp + interval '10 minutes',r.expires_at), code_sent_at = stamp, code_attempts = 5,
      code_count = CASE WHEN code_window_at IS NULL OR code_window_at <= stamp - interval '15 minutes' THEN 1 ELSE code_count + 1 END,
      code_window_at = CASE WHEN code_window_at IS NULL OR code_window_at <= stamp - interval '15 minutes' THEN stamp ELSE code_window_at END
      WHERE id = r.id;
    RETURN jsonb_build_object('ok',true);
  END IF;
  IF p_key IS NULL OR p_key !~ '^[0-9a-f]{64}$' OR p_completion_digest IS NULL OR p_completion_digest !~ '^[0-9a-f]{64}$'
    OR p_new_hash IS NULL OR p_new_hash !~ '^[0-9a-f]{32}:[0-9a-f]{128}$' THEN RETURN jsonb_build_object('error','INVALID_REQUEST'); END IF;
  IF r.code_attempts <= 0 OR r.code_digest IS NULL OR r.code_expires_at <= stamp THEN RETURN jsonb_build_object('error','INVALID_EMAIL_CODE'); END IF;
  IF r.code_digest IS DISTINCT FROM p_code_digest THEN
    UPDATE public.connected_password_change_requests SET code_attempts = code_attempts - 1 WHERE id = r.id;
    RETURN jsonb_build_object('error','INVALID_EMAIL_CODE');
  END IF;
  UPDATE public.connected_site_admins SET password_hash = p_new_hash, updated_at = stamp WHERE id = a.id;
  UPDATE public.connected_password_change_requests SET status = 'completed', completed_at = stamp,
    completion_key = p_key, completion_digest = p_completion_digest, code_digest = NULL, code_attempts = 0
    WHERE id = r.id RETURNING * INTO r;
  INSERT INTO public.connected_password_change_audit(request_id,account_id,actor_id,actor_type,action,reason)
    VALUES(r.id,a.id,a.id::text,'connected-account','completed','Approved password change completed; existing tokens revoked.');
  RETURN jsonb_build_object('request',to_jsonb(r),'replayed',false);
END;
$$;
REVOKE ALL ON FUNCTION public.connected_password_change(text,uuid,uuid,text,text,timestamptz,text,text,text,uuid,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.connected_password_change(text,uuid,uuid,text,text,timestamptz,text,text,text,uuid,text,text,text) TO service_role;
NOTIFY pgrst, 'reload schema';
COMMIT;
