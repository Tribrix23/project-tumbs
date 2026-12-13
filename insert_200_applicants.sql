-- Run this entire file in the Supabase SQL Editor.
-- Adds 200 fictional applicants, 200 credentials, 200 responses, and 200 results.
-- Exactly 50 new applicants choose BS Computer Science. Existing rows stay intact.
-- Emails use the reserved example.org domain; no messages are sent by this SQL.
-- Document images, identity images, and signatures are blank.
-- All 200 applicants use the password hash supplied by the user.
-- Requires the project's schema and migrations through 021.
-- Re-running against the same IDs stops without inserting or updating anything.

BEGIN;

DO $applicants$
DECLARE
  v_test_id constant text := 'test_jcat_2027';
  v_year constant integer := 2027;
  v_password_hash constant text := 'ffe3a264312f19ac33dbea535cc1d5a4:f9d49ade8dce87477df837cdc7ec892ed83e899adf188fd5fb7f59a9144ac2081be215bd2834ca287146db8825f314f6a62b28111ccd33499a51242e37e38c2d';
  v_first_names text[] := ARRAY[
    'Adrian','Angelo','Carlo','Daniel','Diego','Elijah','Gabriel','Isaac',
    'Joaquin','Joshua','Julian','Kyle','Lorenzo','Luis','Marco','Miguel',
    'Nathan','Paolo','Rafael','Sebastian',
    'Alyssa','Andrea','Angela','Beatrice','Bianca','Camille','Chloe','Danielle',
    'Elena','Gabrielle','Hannah','Isabella','Jasmine','Julia','Katrina','Louise',
    'Maria','Nicole','Patricia','Sofia'
  ];
  v_surnames text[] := ARRAY[
    'Santos','Reyes','Cruz','Bautista','Garcia','Mendoza','Ramos','Torres',
    'Flores','Rivera','Gonzales','Castillo','Aquino','Villanueva','Fernandez',
    'Lopez','Perez','Navarro','Dela Cruz','Domingo','Santiago','Soriano',
    'Valdez','Mercado','Salazar','Rosario','Aguilar','Del Rosario','Pascual',
    'Vargas','Francisco','Manalo','Gutierrez','Alvarez','Roxas','David',
    'Tolentino','Cabrera','Enriquez','De Leon'
  ];
  v_cities text[] := ARRAY['Quezon City','Manila','Pasig','Marikina','Makati',
    'Taguig','Mandaluyong','Pasay','Caloocan','San Juan'];
  v_streets text[] := ARRAY['Mabini','Rizal','Bonifacio','Narra','Molave',
    'Sampaguita','Ilang-Ilang','Acacia','Mahogany','Katipunan'];
  v_occupations text[] := ARRAY['Teacher','Accountant','Engineer','Nurse',
    'Business Owner','Office Clerk','Driver','Technician','Sales Associate','Cook'];
  v_other_courses text[];
  v_questions jsonb;
  v_test public.admission_tests%ROWTYPE;
  v_course public.courses%ROWTYPE;
  v_i integer;
  v_j integer;
  v_name_index integer;
  v_total integer := 0;
  v_points integer;
  v_score integer;
  v_gpa numeric(4,2);
  v_correct boolean;
  v_id text;
  v_response_id text;
  v_first text;
  v_middle text;
  v_last text;
  v_full_name text;
  v_email text;
  v_course_id text;
  v_strand text;
  v_city text;
  v_address jsonb;
  v_birth_address jsonb;
  v_answers jsonb;
  v_answer jsonb;
  v_q jsonb;
  v_q_id text;
  v_kind text;
  v_correct_ids jsonb;
  v_wrong_option text;
  v_submitted timestamptz;
  v_created timestamptz;
BEGIN
  -- Validate dependencies before inserting any rows.
  SELECT * INTO v_test FROM public.admission_tests WHERE id = v_test_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Admission test % does not exist. Set v_test_id to the existing JCAT test ID.', v_test_id;
  END IF;
  IF NOT v_test.is_active OR v_test.for_course_faculty THEN
    RAISE EXCEPTION 'Test % must be an active school admission test.', v_test_id;
  END IF;
  v_questions := v_test.config -> 'questions';
  IF jsonb_typeof(v_questions) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Test % has no questions array in config.', v_test_id;
  END IF;
  IF jsonb_array_length(v_questions) = 0 THEN
    RAISE EXCEPTION 'Test % has an empty questions array.', v_test_id;
  END IF;
  IF (SELECT count(DISTINCT q ->> 'id') FROM jsonb_array_elements(v_questions) AS q)
       <> jsonb_array_length(v_questions) THEN
    RAISE EXCEPTION 'Every test question must have a unique, non-null ID.';
  END IF;

  FOR v_q IN SELECT value FROM jsonb_array_elements(v_questions)
  LOOP
    IF v_q ->> 'type' = 'section_break' THEN CONTINUE; END IF;
    v_kind := v_q ->> 'type';
    IF v_kind IS NULL OR v_kind NOT IN
      ('multiple_choice','checkboxes','dropdown','true_false','short_answer') THEN
      RAISE EXCEPTION 'Question % requires manual grading or an unsupported answer type (%). No records were inserted.',
        v_q ->> 'id', v_kind;
    END IF;
    IF coalesce(v_q ->> 'id', '') = '' THEN
      RAISE EXCEPTION 'A question has an empty ID.';
    END IF;
    v_points := (v_q ->> 'points')::integer;
    IF v_points IS NULL OR v_points < 0 THEN
      RAISE EXCEPTION 'Question % needs nonnegative integer points.', v_q ->> 'id';
    END IF;
    IF v_kind = 'short_answer' THEN
      IF btrim(coalesce(v_q ->> 'correctTextAnswer', '')) = '' THEN
        RAISE EXCEPTION 'Question % has no automatic text answer key.', v_q ->> 'id';
      END IF;
    ELSE
      v_correct_ids := v_q -> 'correctOptionIds';
      IF jsonb_typeof(v_correct_ids) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Question % has no option answer key.', v_q ->> 'id';
      END IF;
      IF jsonb_array_length(v_correct_ids) = 0 THEN
        RAISE EXCEPTION 'Question % has an empty answer key.', v_q ->> 'id';
      END IF;
      IF jsonb_typeof(v_q -> 'options') IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Question % has no options array.', v_q ->> 'id';
      END IF;
      IF EXISTS (
        SELECT 1 FROM jsonb_array_elements_text(v_correct_ids) AS c(id)
        WHERE NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(v_q -> 'options') AS o
          WHERE o ->> 'id' = c.id
        )
      ) THEN
        RAISE EXCEPTION 'Question % references an option that does not exist.', v_q ->> 'id';
      END IF;
    END IF;
    v_total := v_total + v_points;
  END LOOP;
  IF v_total <= 0 THEN RAISE EXCEPTION 'Test must have positive total points.'; END IF;

  SELECT array_agg(id ORDER BY id) INTO v_other_courses
  FROM public.courses
  WHERE is_active AND id <> 'CRS-BSCS';
  IF coalesce(cardinality(v_other_courses), 0) <> 13 THEN
    RAISE EXCEPTION 'Expected 13 active courses other than Computer Science; found %.',
      coalesce(cardinality(v_other_courses), 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.courses
    WHERE id = 'CRS-BSCS' AND name = 'BS Computer Science' AND is_active) THEN
    RAISE EXCEPTION 'The active CRS-BSCS / BS Computer Science course is required.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.applicants
    WHERE id IN (SELECT 'APP-' || v_year || '-' || (900000 + n)
                 FROM generate_series(1, 200) AS s(n))
  ) THEN
    RAISE EXCEPTION 'An applicant ID in APP-2027-900001 through APP-2027-900200 already exists. Nothing was added.';
  END IF;

  FOR v_i IN 1..200 LOOP
    v_id := 'APP-' || v_year || '-' || (900000 + v_i);
    -- Same two-part response-ID layout as the application: resp_<token>_<token>.
    v_response_id := 'resp_' || substr(md5(v_id), 1, 7) || '_' || substr(md5(v_id), 8, 8);
    v_name_index := 1 + mod(v_i - 1, 40);
    v_first := v_first_names[v_name_index];
    v_last := v_surnames[1 + mod(((v_i - 1) / 40) * 7 + v_name_index - 1, 40)];
    v_middle := v_surnames[1 + mod(v_i + 12, 40)];
    IF v_middle = v_last THEN
      v_middle := v_surnames[1 + mod(v_i + 13, 40)];
    END IF;
    v_full_name := concat_ws(' ', v_first, v_middle, v_last);
    v_email := lower(v_first || '.' || replace(v_last, ' ', '') || '.' || v_year ||
      lpad(v_i::text, 3, '0') || '@example.org');
    IF v_i <= 50 THEN
      v_course_id := 'CRS-BSCS';
    ELSE
      v_course_id := v_other_courses[1 + mod(v_i - 51, 13)];
    END IF;
    SELECT * INTO STRICT v_course FROM public.courses WHERE id = v_course_id;
    v_strand := CASE
      WHEN v_course_id IN ('CRS-BSBA','CRS-BSA','CRS-BSIE') THEN 'ABM'
      WHEN v_course_id IN ('CRS-ABCOMM','CRS-BSP') THEN 'HUMSS'
      ELSE 'STEM' END;
    v_city := v_cities[1 + mod(v_i - 1, 10)];
    v_address := jsonb_build_object(
      'street', (10 + mod(v_i * 13, 290)) || ' ' || v_streets[1 + mod(v_i - 1, 10)] || ' Street',
      'barangay', '', 'city', v_city, 'province', 'Metro Manila',
      'zipCode', '', 'country', 'Philippines');
    v_birth_address := jsonb_build_object('city', v_city,
      'province', 'Metro Manila', 'country', 'Philippines');
    v_created := now() - interval '35 days' + (v_i - 1) * interval '2 hours';
    v_submitted := v_created + interval '3 days';

    INSERT INTO public.applicants (
      id, email, password_hash, first_name, middle_name, last_name, mobile, dob,
      sex, program, chosen_course, status, course_review_status, is_active,
      activated, credentials_submitted, credentials_submitted_at,
      current_address, permanent_address, birth_address,
      course_photo_url, course_signature_url, course_identity_submitted_at, created_at
    ) VALUES (
      v_id, v_email, v_password_hash, v_first, v_middle, v_last, '',
      date '2007-01-01' + mod(v_i * 37, 650),
      CASE WHEN v_name_index <= 20 THEN 'M' ELSE 'F' END,
      v_course.name, v_course.name, 'For Verification', 'For Verification', true,
      true, true, v_created + interval '1 day', v_address, v_address,
      v_birth_address, NULL, NULL, NULL, v_created
    );

    INSERT INTO public.applicant_credentials (
      id, applicant_id, address_info, family_info, elementary_background,
      shs_background, documents, metadata, status, submitted_at, updated_at
    ) VALUES (
      'CRED-' || v_id, v_id,
      jsonb_build_object('currentAddress', v_address, 'sameAsCurrent', true,
        'permanentAddress', v_address, 'birthAddress', v_birth_address),
      jsonb_build_object(
        'fatherFirstName', v_first_names[1 + mod(v_i + 6, 20)],
        'fatherMiddleName', v_surnames[1 + mod(v_i + 8, 40)],
        'fatherLastName', v_last,
        'fatherOccupation', v_occupations[1 + mod(v_i - 1, 10)],
        'fatherContact', '', 'fatherAddress', v_address ->> 'street', 'fatherSameAsCurrent', true,
        'motherFirstName', v_first_names[21 + mod(v_i + 3, 20)],
        'motherMiddleName', v_surnames[1 + mod(v_i + 9, 40)],
        'motherLastName', v_middle,
        'motherOccupation', v_occupations[1 + mod(v_i + 3, 10)],
        'motherContact', '', 'motherAddress', v_address ->> 'street', 'motherSameAsCurrent', true,
        'numberOfSiblings', mod(v_i, 5)::text,
        'birthOrder', (ARRAY['1st','2nd','3rd','4th','5th'])[1 + mod(v_i, 5)],
        'monthlyHouseholdIncome', (18000 + mod(v_i * 1750, 72000))::text,
        'guardianFullName', '', 'guardianRelationship', '', 'guardianContact', '',
        'guardianAddress', '', 'guardianSameAsCurrent', true),
      jsonb_build_object('schoolName', v_city || ' Central Elementary School',
        'yearGraduated', (extract(year FROM date '2007-01-01' + mod(v_i * 37, 650))::integer + 12)::text,
        'location', v_city, 'barangay', '', 'city', v_city,
        'province', 'Metro Manila', 'country', 'Philippines'),
      jsonb_build_object('shsName', v_city || ' Senior High School',
        'shsAddress', v_city || ', Metro Manila, Philippines',
        'location', v_city, 'barangay', '', 'city', v_city,
        'province', 'Metro Manila', 'country', 'Philippines', 'schoolType', 'Public',
        'lrn', '', 'strand', v_strand,
        'gwa', (80 + mod(v_i * 17, 195)::numeric / 10)::text,
        'yearGraduated', (extract(year FROM date '2007-01-01' + mod(v_i * 37, 650))::integer + 18)::text,
        'honors', CASE WHEN 80 + mod(v_i * 17, 195)::numeric / 10 >= 98
          THEN 'With Highest Honors'
          WHEN 80 + mod(v_i * 17, 195)::numeric / 10 >= 95 THEN 'With High Honors'
          WHEN 80 + mod(v_i * 17, 195)::numeric / 10 >= 90 THEN 'With Honors'
          ELSE '' END),
      '{}'::jsonb,
      jsonb_build_object('applicantEmail', v_email, 'applicantName', v_full_name,
        'uploadedCount', 0, 'r2UploadedCount', 0,
        'submittedAt', v_created + interval '1 day'),
      'Submitted', v_created + interval '1 day', v_created + interval '1 day'
    );

    -- Generate valid question/option IDs from the existing test, never guessed IDs.
    -- Vary accuracy from 50% to 100%; compute scores from the actual answers.
    v_answers := '{}'::jsonb;
    v_score := 0;
    v_j := 0;
    FOR v_q IN SELECT value FROM jsonb_array_elements(v_questions) LOOP
      IF v_q ->> 'type' = 'section_break' THEN CONTINUE; END IF;
      v_j := v_j + 1;
      v_q_id := v_q ->> 'id';
      v_kind := v_q ->> 'type';
      v_points := (v_q ->> 'points')::integer;
      v_correct := mod(v_i * 31 + v_j * 17, 100) < 50 + mod(v_i, 11) * 5;
      IF v_kind = 'short_answer' THEN
        v_answer := jsonb_build_object('textAnswer', CASE WHEN v_correct
          THEN v_q ->> 'correctTextAnswer' ELSE '' END);
      ELSE
        v_correct_ids := v_q -> 'correctOptionIds';
        IF v_correct THEN
          v_answer := jsonb_build_object('selectedOptionIds', CASE
            WHEN v_kind = 'checkboxes' THEN v_correct_ids
            ELSE jsonb_build_array(v_correct_ids ->> 0) END);
        ELSE
          SELECT o ->> 'id' INTO v_wrong_option
          FROM jsonb_array_elements(v_q -> 'options') AS o
          WHERE NOT (v_correct_ids ? (o ->> 'id')) LIMIT 1;
          v_answer := jsonb_build_object('selectedOptionIds', CASE
            WHEN v_wrong_option IS NOT NULL THEN jsonb_build_array(v_wrong_option)
            WHEN v_kind = 'checkboxes' THEN v_correct_ids - 0
            ELSE '[]'::jsonb END);
        END IF;
      END IF;
      v_answers := v_answers || jsonb_build_object(v_q_id, v_answer);
      IF v_correct THEN v_score := v_score + v_points; END IF;
    END LOOP;
    v_gpa := round(v_score::numeric / v_total * 4, 2);

    INSERT INTO public.admission_test_responses (
      id, test_id, applicant_id, applicant_name, applicant_email, answers,
      auto_score, total_possible_points, duration_seconds, for_course_faculty,
      faculty_email, is_active, submitted_at
    ) VALUES (
      v_response_id, v_test_id, v_id, v_full_name, v_email, v_answers,
      v_score, v_total,
      CASE WHEN coalesce((v_test.config ->> 'timeLimitMinutes')::integer, 0) * 60
                  + coalesce((v_test.config ->> 'timeLimitSeconds')::integer, 0) > 0
        THEN greatest(1, floor(
          (coalesce((v_test.config ->> 'timeLimitMinutes')::integer, 0) * 60
          + coalesce((v_test.config ->> 'timeLimitSeconds')::integer, 0))
          * (0.55 + mod(v_i * 7, 40)::numeric / 100))::integer)
        ELSE 900 + mod(v_i * 47, 1200) END,
      false, v_test.created_by, true, v_submitted
    );

    INSERT INTO public.exam_results (
      id, response_id, test_id, applicant_id, applicant_name, applicant_email,
      applied_program, total_score, total_possible_points, computed_gpa,
      min_gpa_required, qualified, status, is_active, released_at
    ) VALUES (
      'res_' || v_response_id, v_response_id, v_test_id, v_id, v_full_name, v_email,
      v_course.name, v_score, v_total, v_gpa, v_course.minimum_gpa,
      v_gpa >= v_course.minimum_gpa, 'Released', true, v_submitted + interval '1 day'
    );
  END LOOP;

  -- These checks roll the entire transaction back if the requested counts differ.
  IF (SELECT count(*) FROM public.applicants
      WHERE id BETWEEN 'APP-2027-900001' AND 'APP-2027-900200') <> 200
    OR (SELECT count(*) FROM public.applicants
      WHERE id BETWEEN 'APP-2027-900001' AND 'APP-2027-900200'
        AND chosen_course = 'BS Computer Science') <> 50
    OR (SELECT count(*) FROM public.applicant_credentials
      WHERE applicant_id BETWEEN 'APP-2027-900001' AND 'APP-2027-900200') <> 200
    OR (SELECT count(*) FROM public.admission_test_responses
      WHERE applicant_id BETWEEN 'APP-2027-900001' AND 'APP-2027-900200') <> 200
    OR (SELECT count(*) FROM public.exam_results
      WHERE applicant_id BETWEEN 'APP-2027-900001' AND 'APP-2027-900200') <> 200 THEN
    RAISE EXCEPTION 'Applicant/course/credential/response/result count verification failed.';
  END IF;
END;
$applicants$;

-- Review the distribution and scores produced by this run.
SELECT a.program AS course, count(*) AS applicants,
  count(c.id) AS credential_records, count(r.id) AS test_responses,
  min(r.auto_score) AS lowest_score, max(r.auto_score) AS highest_score,
  max(r.total_possible_points) AS possible_points,
  count(*) FILTER (WHERE e.qualified) AS qualified,
  count(*) FILTER (WHERE NOT e.qualified) AS below_course_requirement
FROM public.applicants AS a
JOIN public.applicant_credentials AS c ON c.applicant_id = a.id
JOIN public.admission_test_responses AS r ON r.applicant_id = a.id
JOIN public.exam_results AS e ON e.response_id = r.id
WHERE a.id BETWEEN 'APP-2027-900001' AND 'APP-2027-900200'
GROUP BY a.program
ORDER BY applicants DESC, a.program;

COMMIT;
