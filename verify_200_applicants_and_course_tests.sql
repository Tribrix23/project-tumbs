-- Run AFTER insert_200_applicants.sql if the 200 applicants already exist.
-- Updates only APP-2027-900001 through APP-2027-900200.
-- Sets both faculty approval fields to 'Verified & Approved'.
-- Generates graded general and course responses, and releases their results.
-- Uses existing published course tests only, matched by subject and faculty owner.
-- Never creates or changes admission tests; missing or inconsistent linkage stops the run.
-- Existing course tests/configuration and credential documents are not changed.
-- Generated manual answers have manualPoints and marked=true, as in the UI.
-- These are generated database states, not evidence that a person reviewed them.
-- No emails are sent, and no faculty accounts or signatures are fabricated.
-- Requires migrations 007, 013, 015, 017, 018, 019 and 021.
BEGIN;

DO $faculty_completion$
DECLARE
  v_general_id constant text := 'test_jcat_2027';
  v_password_hash constant text := 'ffe3a264312f19ac33dbea535cc1d5a4:f9d49ade8dce87477df837cdc7ec892ed83e899adf188fd5fb7f59a9144ac2081be215bd2834ca287146db8825f314f6a62b28111ccd33499a51242e37e38c2d';
  v_course record;
  v_app record;
  v_test record;
  v_q jsonb;
  v_questions jsonb;
  v_answers jsonb;
  v_answer jsonb;
  v_correct_ids jsonb;
  v_option_ids jsonb;
  v_selected jsonb;
  v_response_id text;
  v_existing_count integer;
  v_total integer;
  v_target integer;
  v_floor integer;
  v_auto integer;
  v_manual_total integer;
  v_earned integer;
  v_points integer;
  v_i integer;
  v_question_id text;
  v_kind text;
  v_wrong text;
  v_manual boolean;
  v_gpa numeric(4,2);
  v_submitted timestamptz;
  v_expected integer := 0;
  v_done integer := 0;
BEGIN
  -- Lock only the requested applicants and require the original submitted data.
  PERFORM id FROM public.applicants
    WHERE id BETWEEN 'APP-2027-900001' AND 'APP-2027-900200' FOR UPDATE;
  IF (SELECT count(*) FROM public.applicants
      WHERE id BETWEEN 'APP-2027-900001' AND 'APP-2027-900200') <> 200 THEN
    RAISE EXCEPTION 'Expected all 200 applicants. Run insert_200_applicants.sql first.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.applicants a
    LEFT JOIN public.applicant_credentials c ON c.applicant_id = a.id
    LEFT JOIN public.courses cr ON cr.name = a.chosen_course AND cr.is_active
    WHERE a.id BETWEEN 'APP-2027-900001' AND 'APP-2027-900200'
      AND (NOT a.is_active OR NOT a.credentials_submitted OR c.id IS NULL
        OR c.status <> 'Submitted' OR c.metadata @> '{"synthetic":true}'::jsonb
        OR cr.id IS NULL OR a.program IS DISTINCT FROM a.chosen_course
        OR cr.minimum_gpa < 0 OR cr.minimum_gpa > 4)
  ) THEN
    RAISE EXCEPTION 'All applicants need active chosen courses and submitted credential records before approval.';
  END IF;
  IF (SELECT count(*) FROM public.applicants
      WHERE id BETWEEN 'APP-2027-900001' AND 'APP-2027-900200'
      AND chosen_course = 'BS Computer Science') <> 50 THEN
    RAISE EXCEPTION 'Expected exactly 50 Computer Science applicants.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.admission_tests
    WHERE id = v_general_id AND is_active AND status = 'published' AND NOT for_course_faculty) THEN
    RAISE EXCEPTION 'General admission test % must exist, be active and be published.', v_general_id;
  END IF;

  FOR v_course IN
    SELECT DISTINCT cr.id, cr.name FROM public.courses cr
    JOIN public.applicants a ON a.chosen_course = cr.name
    WHERE a.id BETWEEN 'APP-2027-900001' AND 'APP-2027-900200'
    ORDER BY cr.id
  LOOP
    -- The portal matches subject to chosen_course. Faculty dashboards match
    -- created_by/faculty_email; enforce the owner's assigned course as well.
    IF NOT EXISTS (
      SELECT 1 FROM public.admission_tests t JOIN public.faculty_users f
        ON lower(btrim(f.email)) = lower(btrim(t.created_by))
      WHERE t.is_active AND t.status = 'published' AND t.for_course_faculty
        AND lower(btrim(t.subject)) = lower(btrim(v_course.name))
        AND (nullif(btrim(t.course_id), '') IS NULL OR t.course_id = v_course.id)
        AND f.is_active AND (f.course_faculty OR f.role = 'Course Faculty')
        AND (f.course_id = v_course.id OR (nullif(btrim(f.course_id), '') IS NULL
          AND lower(f.email) = lower(replace(v_course.id, 'CRS-', '') || '.faculty@jdjs.edu')))
    ) THEN
      RAISE EXCEPTION 'No eligible existing published faculty test was found for %. Check subject, for_course_faculty, created_by and the faculty course assignment. No new tests will be created.', v_course.name;
    END IF;
  END LOOP;

  FOR v_app IN
    SELECT a.*, cr.id AS selected_course_id, cr.minimum_gpa,
      row_number() OVER (ORDER BY a.id)::integer AS sequence_number
    FROM public.applicants a JOIN public.courses cr ON cr.name = a.chosen_course
    WHERE a.id BETWEEN 'APP-2027-900001' AND 'APP-2027-900200' ORDER BY a.id
  LOOP
    v_i := v_app.sequence_number;
    FOR v_test IN
      SELECT t.* FROM public.admission_tests t
      WHERE t.id = v_general_id OR (
        t.is_active AND t.status = 'published' AND t.for_course_faculty
        AND lower(btrim(t.subject)) = lower(btrim(v_app.chosen_course))
        AND (nullif(btrim(t.course_id), '') IS NULL OR t.course_id = v_app.selected_course_id)
        AND EXISTS (SELECT 1 FROM public.faculty_users f
          WHERE lower(btrim(f.email)) = lower(btrim(t.created_by))
            AND f.is_active AND (f.course_faculty OR f.role = 'Course Faculty')
            AND (f.course_id = v_app.selected_course_id OR (nullif(btrim(f.course_id), '') IS NULL
              AND lower(f.email) = lower(replace(v_app.selected_course_id, 'CRS-', '') || '.faculty@jdjs.edu'))))
      ) ORDER BY t.for_course_faculty, t.id
    LOOP
      v_expected := v_expected + 1;
      v_questions := v_test.config -> 'questions';
      IF jsonb_typeof(v_questions) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Test % has no questions array.', v_test.id;
      END IF;
      IF jsonb_array_length(v_questions) = 0 THEN
        RAISE EXCEPTION 'Test % has no questions.', v_test.id;
      END IF;
      IF (SELECT count(DISTINCT q ->> 'id') FROM jsonb_array_elements(v_questions) AS q)
        <> jsonb_array_length(v_questions) THEN
        RAISE EXCEPTION 'Question IDs must be unique and non-null in test %.', v_test.id;
      END IF;
      v_total := 0;
      FOR v_q IN SELECT value FROM jsonb_array_elements(v_questions) LOOP
        IF v_q ->> 'type' = 'section_break' THEN CONTINUE; END IF;
        v_kind := v_q ->> 'type';
        v_points := (v_q ->> 'points')::integer;
        IF v_kind IS NULL OR v_kind NOT IN ('multiple_choice','checkboxes','dropdown',
          'true_false','short_answer','paragraph','linear_scale')
          OR v_points IS NULL OR v_points < 0 OR coalesce(v_q ->> 'id', '') = '' THEN
          RAISE EXCEPTION 'Invalid question % in test %.', v_q ->> 'id', v_test.id;
        END IF;
        IF v_kind IN ('multiple_choice','checkboxes','dropdown','true_false') THEN
          IF jsonb_typeof(v_q -> 'options') IS DISTINCT FROM 'array'
            OR jsonb_typeof(v_q -> 'correctOptionIds') IS DISTINCT FROM 'array' THEN
            RAISE EXCEPTION 'Invalid option configuration for question %.', v_q ->> 'id';
          END IF;
          IF jsonb_array_length(v_q -> 'options') = 0 OR EXISTS (
            SELECT 1 FROM jsonb_array_elements_text(v_q -> 'correctOptionIds') AS c(id)
            WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_q -> 'options') AS o
              WHERE o ->> 'id' = c.id)
          ) THEN
            RAISE EXCEPTION 'Missing options or invalid answer key for question %.', v_q ->> 'id';
          END IF;
        END IF;
        v_total := v_total + v_points;
      END LOOP;
      IF v_total <= 0 THEN RAISE EXCEPTION 'Test % needs positive points.', v_test.id; END IF;

      -- Generate varied qualifying scores; do not merely flip qualified=true.
      -- Weighted auto questions receive full or zero credit; manual questions
      -- can receive partial credit. Later results use the actual summed points.
      v_floor := ceil(v_total * greatest(v_app.minimum_gpa / 4, 0.70))::integer;
      v_target := least(v_total, v_floor + mod(v_i * 7 + length(v_test.id), v_total - v_floor + 1));
      v_answers := '{}'::jsonb;
      v_auto := 0;
      v_manual_total := 0;
      FOR v_q IN
        SELECT value FROM jsonb_array_elements(v_questions)
        ORDER BY md5(v_app.id || ':' || v_test.id || ':' || (value ->> 'id'))
      LOOP
        IF v_q ->> 'type' = 'section_break' THEN CONTINUE; END IF;
        v_question_id := v_q ->> 'id';
        v_kind := v_q ->> 'type';
        v_points := (v_q ->> 'points')::integer;
        v_manual := coalesce((v_test.config ->> 'autoGrade')::boolean, true) = false
          OR v_kind IN ('paragraph','linear_scale')
          OR (v_kind = 'short_answer' AND btrim(coalesce(v_q ->> 'correctTextAnswer', '')) = '')
          OR (v_kind IN ('multiple_choice','checkboxes','dropdown','true_false')
            AND jsonb_array_length(v_q -> 'correctOptionIds') = 0);
        v_earned := CASE WHEN v_auto + v_manual_total < v_target THEN
          CASE WHEN v_manual THEN least(v_points, v_target - v_auto - v_manual_total)
            ELSE v_points END ELSE 0 END;

        IF v_kind IN ('multiple_choice','checkboxes','dropdown','true_false') THEN
          v_correct_ids := v_q -> 'correctOptionIds';
          SELECT jsonb_agg(o ->> 'id' ORDER BY ord) INTO v_option_ids
          FROM jsonb_array_elements(v_q -> 'options') WITH ORDINALITY AS choices(o, ord);
          IF jsonb_array_length(v_correct_ids) = 0 THEN
            v_selected := jsonb_build_array(v_option_ids ->> mod(v_i, jsonb_array_length(v_option_ids)));
          ELSIF v_earned > 0 THEN
            v_selected := CASE WHEN v_kind = 'checkboxes' THEN v_correct_ids
              ELSE jsonb_build_array(v_correct_ids ->> 0) END;
          ELSE
            SELECT o ->> 'id' INTO v_wrong FROM jsonb_array_elements(v_q -> 'options') AS o
              WHERE NOT (v_correct_ids ? (o ->> 'id')) LIMIT 1;
            v_selected := CASE WHEN v_wrong IS NOT NULL THEN jsonb_build_array(v_wrong)
              WHEN v_kind = 'checkboxes' THEN v_correct_ids - 0 ELSE '[]'::jsonb END;
            -- If every available single choice is correct (or a checkbox has
            -- only one option), give a valid answer instead of leaving it blank.
            IF jsonb_array_length(v_selected) = 0 THEN
              v_selected := CASE WHEN v_kind = 'checkboxes' THEN v_correct_ids
                ELSE jsonb_build_array(v_correct_ids ->> 0) END;
              IF NOT v_manual THEN v_earned := v_points; END IF;
            END IF;
          END IF;
          v_answer := jsonb_build_object('selectedOptionIds', v_selected);
        ELSIF v_kind = 'linear_scale' THEN
          v_answer := jsonb_build_object('scaleValue',
            coalesce((v_q ->> 'scaleMin')::integer, 1) + mod(v_i,
              greatest(1, coalesce((v_q ->> 'scaleMax')::integer, 5)
                - coalesce((v_q ->> 'scaleMin')::integer, 1) + 1)));
        ELSE
          v_answer := jsonb_build_object('textAnswer', CASE
            WHEN btrim(coalesce(v_q ->> 'correctTextAnswer', '')) <> '' THEN
              CASE WHEN v_earned > 0 THEN v_q ->> 'correctTextAnswer'
                WHEN btrim(v_q ->> 'correctTextAnswer') ~ '^[+-]?[0-9]+([.][0-9]+)?$'
                  THEN ((btrim(v_q ->> 'correctTextAnswer'))::numeric + 1)::text
                WHEN lower(btrim(v_q ->> 'correctTextAnswer')) <> 'i am unsure.' THEN 'I am unsure.'
                ELSE 'No conclusion.' END
            ELSE 'I would identify the problem, examine the available evidence, and compare possible solutions. '
              || 'For ' || v_app.chosen_course || ', I would explain my assumptions, apply relevant principles, '
              || 'check the result, and consider its practical and ethical implications.' END);
        END IF;
        IF v_manual THEN
          v_answer := v_answer || jsonb_build_object('manualPoints', v_earned, 'marked', true);
          v_manual_total := v_manual_total + v_earned;
        ELSE
          v_auto := v_auto + v_earned;
        END IF;
        v_answers := v_answers || jsonb_build_object(v_question_id, v_answer);
      END LOOP;
      v_gpa := round((v_auto + v_manual_total)::numeric / v_total * 4, 2);
      IF v_gpa < v_app.minimum_gpa THEN
        RAISE EXCEPTION 'Generated score for % on % does not meet the course requirement.', v_app.id, v_test.id;
      END IF;

      SELECT count(*), min(id) INTO v_existing_count, v_response_id
      FROM public.admission_test_responses
      WHERE test_id = v_test.id AND (applicant_id = v_app.id OR lower(applicant_email) = lower(v_app.email));
      IF v_existing_count > 1 THEN
        RAISE EXCEPTION 'Multiple responses exist for % on %. Resolve duplicates first.', v_app.id, v_test.id;
      END IF;
      IF v_existing_count = 0 THEN
        v_response_id := 'resp_' || substr(md5(v_app.id || ':' || v_test.id), 1, 7)
          || '_' || substr(md5(v_app.id || ':' || v_test.id), 8, 8);
      END IF;
      IF EXISTS (SELECT 1 FROM public.admission_test_responses WHERE id = v_response_id
        AND (test_id <> v_test.id OR applicant_id IS DISTINCT FROM v_app.id)) THEN
        RAISE EXCEPTION 'Response ID % belongs to a different applicant or test.', v_response_id;
      END IF;
      IF EXISTS (SELECT 1 FROM public.exam_disqualifications
        WHERE test_id = v_test.id AND is_active
          AND (applicant_id = v_app.id OR lower(applicant_email) = lower(v_app.email))) THEN
        RAISE EXCEPTION 'Applicant % is disqualified from test %. Review that record first.', v_app.id, v_test.id;
      END IF;
      v_submitted := now() - CASE WHEN v_test.for_course_faculty THEN interval '2 days' ELSE interval '4 days' END;
      INSERT INTO public.admission_test_responses (
        id, test_id, applicant_id, applicant_name, applicant_email, answers,
        auto_score, total_possible_points, duration_seconds, is_active,
        for_course_faculty, faculty_email, submitted_at
      ) VALUES (
        v_response_id, v_test.id, v_app.id,
        concat_ws(' ', v_app.first_name, nullif(v_app.middle_name, ''), v_app.last_name),
        v_app.email, v_answers, v_auto, v_total,
        CASE WHEN coalesce((v_test.config ->> 'timeLimitMinutes')::integer, 60) * 60
          + coalesce((v_test.config ->> 'timeLimitSeconds')::integer, 0) > 0 THEN greatest(1, floor(
          (coalesce((v_test.config ->> 'timeLimitMinutes')::integer, 60) * 60
            + coalesce((v_test.config ->> 'timeLimitSeconds')::integer, 0))
          * (0.55 + mod(v_i * 7, 40)::numeric / 100))::integer)
          ELSE 900 + mod(v_i * 47, 1200) END,
        true, v_test.for_course_faculty, v_test.created_by, v_submitted
      ) ON CONFLICT (id) DO UPDATE SET
        applicant_id = EXCLUDED.applicant_id, applicant_name = EXCLUDED.applicant_name,
        applicant_email = EXCLUDED.applicant_email, answers = EXCLUDED.answers,
        auto_score = EXCLUDED.auto_score, total_possible_points = EXCLUDED.total_possible_points,
        duration_seconds = EXCLUDED.duration_seconds, is_active = true,
        for_course_faculty = EXCLUDED.for_course_faculty, faculty_email = EXCLUDED.faculty_email,
        submitted_at = EXCLUDED.submitted_at;

      INSERT INTO public.exam_results (
        id, response_id, test_id, applicant_id, applicant_name, applicant_email,
        applied_program, total_score, total_possible_points, computed_gpa,
        min_gpa_required, qualified, status, is_active, released_at
      ) VALUES (
        'res_' || v_response_id, v_response_id, v_test.id, v_app.id,
        concat_ws(' ', v_app.first_name, nullif(v_app.middle_name, ''), v_app.last_name),
        v_app.email, v_app.chosen_course, v_auto + v_manual_total, v_total, v_gpa,
        v_app.minimum_gpa, v_gpa >= v_app.minimum_gpa, 'Released', true, v_submitted + interval '1 day'
      ) ON CONFLICT (response_id) DO UPDATE SET
        test_id = EXCLUDED.test_id, applicant_id = EXCLUDED.applicant_id,
        applicant_name = EXCLUDED.applicant_name, applicant_email = EXCLUDED.applicant_email,
        applied_program = EXCLUDED.applied_program, total_score = EXCLUDED.total_score,
        total_possible_points = EXCLUDED.total_possible_points, computed_gpa = EXCLUDED.computed_gpa,
        min_gpa_required = EXCLUDED.min_gpa_required, qualified = EXCLUDED.qualified,
        status = 'Released', is_active = true, released_at = EXCLUDED.released_at;
      v_done := v_done + 1;
    END LOOP;
  END LOOP;

  -- Credentials stay Submitted, matching both approval APIs and class lists.
  -- They are not updated after approval, so the credential-lock trigger stays intact.
  UPDATE public.applicants SET status = 'Verified & Approved',
    course_review_status = 'Verified & Approved', activated = true,
    password_hash = v_password_hash,
    course_identity_submitted_at = coalesce(course_identity_submitted_at, now() - interval '3 days')
  WHERE id BETWEEN 'APP-2027-900001' AND 'APP-2027-900200';

  IF v_done <> v_expected OR v_done < 400 OR EXISTS (
    SELECT 1 FROM public.applicants a
    WHERE a.id BETWEEN 'APP-2027-900001' AND 'APP-2027-900200'
      AND NOT EXISTS (SELECT 1 FROM public.admission_test_responses r
        JOIN public.exam_results e ON e.response_id = r.id
        WHERE r.applicant_id = a.id AND r.for_course_faculty AND r.is_active
          AND e.status = 'Released' AND e.is_active AND e.qualified)
  ) THEN
    RAISE EXCEPTION 'Completion validation failed. The entire transaction has been rolled back.';
  END IF;
  RAISE NOTICE 'Approved 200 applicants in both faculty workflows; generated/updated % graded attempts using existing tests only.',
    v_done;
END;
$faculty_completion$;

SELECT a.chosen_course AS course, count(*) AS applicants,
  count(*) FILTER (WHERE a.status = 'Verified & Approved') AS admissions_approved,
  count(*) FILTER (WHERE a.course_review_status = 'Verified & Approved') AS course_faculty_approved,
  count(*) FILTER (WHERE EXISTS (
    SELECT 1 FROM public.admission_test_responses r
    JOIN public.exam_results e ON e.response_id = r.id
    WHERE r.applicant_id = a.id AND r.is_active AND r.for_course_faculty
      AND e.is_active AND e.status = 'Released' AND e.qualified
  )) AS completed_course_exam
FROM public.applicants a
WHERE a.id BETWEEN 'APP-2027-900001' AND 'APP-2027-900200'
GROUP BY a.chosen_course ORDER BY applicants DESC, course;

COMMIT;
