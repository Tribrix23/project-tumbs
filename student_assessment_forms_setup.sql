-- Run once in Supabase SQL Editor to enable saved Student Assessment Forms.
-- Requires the existing applicants, courses, faculty_users and academic periods.
BEGIN;
CREATE TABLE IF NOT EXISTS public.student_assessment_forms (
  applicant_id text NOT NULL REFERENCES public.applicants(id),
  period_id uuid NOT NULL REFERENCES public.school_academic_periods(id),
  course_id text NOT NULL REFERENCES public.courses(id),
  content jsonb NOT NULL CHECK (jsonb_typeof(content) = 'object' AND octet_length(content::text) <= 500000),
  revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
  updated_by text NOT NULL REFERENCES public.faculty_users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (applicant_id, period_id)
);
ALTER TABLE public.student_assessment_forms ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS student_assessment_forms_course_period_idx
  ON public.student_assessment_forms(course_id, period_id);

CREATE OR REPLACE FUNCTION public.save_student_assessment_form(
  target_applicant_id text, target_period_id uuid, target_course_id text,
  expected_revision bigint, form_content jsonb, faculty_id text
) RETURNS bigint
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE current_revision bigint; existing_course text; next_revision bigint;
BEGIN
  IF expected_revision IS NULL OR expected_revision < 0 OR form_content IS NULL
    OR jsonb_typeof(form_content) <> 'object' OR octet_length(form_content::text) > 500000 THEN
    RAISE EXCEPTION 'Invalid assessment payload' USING ERRCODE = '22023';
  END IF;
  PERFORM id FROM public.faculty_users f WHERE f.id = faculty_id AND f.is_active
    AND NOT f.must_change_password AND (f.course_faculty OR f.role = 'Course Faculty')
    AND (f.course_id = target_course_id OR (nullif(btrim(f.course_id), '') IS NULL
      AND lower(f.email) = lower(replace(target_course_id, 'CRS-', '') || '.faculty@jdjs.edu'))) FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Faculty course assignment is required' USING ERRCODE = '23514'; END IF;
  PERFORM id FROM public.school_academic_periods
    WHERE id = target_period_id AND status <> 'Closed' FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Choose an open academic term' USING ERRCODE = '23514'; END IF;
  PERFORM a.id FROM public.applicants a JOIN public.courses c ON c.name = a.chosen_course
    WHERE a.id = target_applicant_id AND c.id = target_course_id AND c.is_active
      AND a.is_active AND a.credentials_submitted AND a.course_review_status = 'Verified & Approved'
      AND a.status <> 'Disqualified'
      AND EXISTS (SELECT 1 FROM public.applicant_credentials cr WHERE cr.applicant_id = a.id
        AND cr.status = 'Submitted' AND NOT cr.metadata @> '{"synthetic":true}'::jsonb)
    FOR SHARE OF a;
  IF NOT FOUND THEN RAISE EXCEPTION 'Choose an approved student in your course' USING ERRCODE = '23514'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(target_applicant_id || ':' || target_period_id::text, 0));
  SELECT revision, course_id INTO current_revision, existing_course
    FROM public.student_assessment_forms WHERE applicant_id = target_applicant_id AND period_id = target_period_id FOR UPDATE;
  IF coalesce(current_revision, 0) <> expected_revision OR (existing_course IS NOT NULL AND existing_course <> target_course_id) THEN
    RAISE EXCEPTION 'Assessment changed; reload before saving' USING ERRCODE = '40001';
  END IF;
  next_revision := coalesce(current_revision, 0) + 1;
  INSERT INTO public.student_assessment_forms(applicant_id, period_id, course_id, content, revision, updated_by)
    VALUES(target_applicant_id, target_period_id, target_course_id, form_content, next_revision, faculty_id)
    ON CONFLICT (applicant_id, period_id) DO UPDATE SET content = EXCLUDED.content,
      revision = EXCLUDED.revision, updated_by = EXCLUDED.updated_by, updated_at = now();
  RETURN next_revision;
END;
$$;
REVOKE ALL ON TABLE public.student_assessment_forms FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.student_assessment_forms TO service_role;
REVOKE ALL ON FUNCTION public.save_student_assessment_form(text, uuid, text, bigint, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_student_assessment_form(text, uuid, text, bigint, jsonb, text) TO service_role;
NOTIFY pgrst, 'reload schema';
COMMIT;
