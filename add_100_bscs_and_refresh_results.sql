-- Run this complete file AFTER the original 200 applicants have been inserted.
-- Adds APP-2027-900201 through APP-2027-900300, all BS Computer Science.
-- Replaces the existing test_bscs_2027 question set with 100 one-point questions
-- in five sections, then regenerates answers/scores/results for all 300 generated
-- applicants. Other course test configurations are preserved.
-- Both faculty approval fields are set. The original supplied password hash is used.
-- Documents/photos/signatures remain blank. These are generated applicant records.
-- Every existing result is recalculated from answers, including manualPoints.
-- Scores vary; perfect scores are avoided whenever a qualifying non-perfect score
-- is attainable with that test's point weights. BSCS scores will be below 100/100.
-- Stops atomically if an ID conflicts, prerequisites are missing, or the BSCS test
-- has attempts belonging to people outside this generated group. No emails sent.
-- Running twice stops on the new IDs and makes no further changes.
BEGIN;

DO $extend_bscs$
DECLARE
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
  v_course public.courses%ROWTYPE;
  v_test public.admission_tests%ROWTYPE;
  v_i integer;
  v_j integer;
  v_n integer;
  v_s integer;
  v_k integer;
  v_slot integer;
  v_value integer;
  v_name_index integer;
  v_id text;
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
  v_created timestamptz;
  v_submitted timestamptz;
  v_questions jsonb := '[]'::jsonb;
  v_options jsonb;
  v_item jsonb;
  v_title text;
  v_correct text;
  v_wrong1 text;
  v_wrong2 text;
  v_wrong3 text;
  v_sections text[] := ARRAY[
    'Mathematics and Quantitative Reasoning', 'Logic and Discrete Mathematics',
    'Programming and Algorithms', 'Computer Fundamentals and Data Representation',
    'Reading, Problem Solving and Data Literacy'];
  v_static constant jsonb := $items${
    "21":["What is true AND false?","False","True","Both true and false","Undefined"],
    "22":["What is true OR false in inclusive Boolean logic?","True","False","Neither true nor false","Undefined"],
    "23":["What is true XOR true?","False","True","Both true and false","Undefined"],
    "24":["Which statement is equivalent to NOT (P AND Q)?","(NOT P) OR (NOT Q)","(NOT P) AND (NOT Q)","P AND Q","P OR Q"],
    "56":["Which structure removes elements in last-in, first-out order?","Stack","Queue","Set","Adjacency matrix"],
    "57":["Which structure removes elements in first-in, first-out order?","Queue","Stack","Binary search tree","Hash set"],
    "58":["What is the worst-case search complexity of binary search on a sorted array?","O(log n)","O(n squared)","O(n)","O(n cubed)"],
    "59":["Which condition is necessary for a recursive algorithm to terminate?","A reachable base case and progress toward it","A recursive call on identical input forever","A larger input on every call without a bound","No return statements in any branch"],
    "60":["Which algorithm repeatedly selects the smallest remaining element for the next sorted position?","Selection sort","Binary search","Depth-first search","Hash lookup"],
    "76":["Which component executes machine instructions?","CPU","Keyboard","Monitor","Network cable"],
    "77":["Which storage is normally volatile main memory?","RAM","Solid-state drive","Optical disc","Read-only firmware"],
    "78":["What does a relational database primary key do?","Uniquely identifies each row","Allows duplicate identifiers by definition","Encrypts every database page","Sorts every query automatically"],
    "79":["What is the principal purpose of DNS?","Resolve domain names to IP addresses","Allocate CPU instructions","Replace file backups","Render webpage fonts"],
    "80":["Which software manages processes, memory and hardware resources?","Operating system","Spreadsheet chart","Image file","Presentation slide"],
    "91":["A study of 40 volunteers found that 25 preferred interface A. Which conclusion is directly supported?","Most participants in that study preferred A","Every user everywhere prefers A","Interface B never works","The study proves why A was preferred"],
    "92":["A report says the failure count fell from 12 to 6 after an update. Which claim needs more evidence?","The update alone caused the reduction","There were six fewer failures","The later count was half the earlier count","The earlier count exceeded the later count"],
    "93":["Two independent sources disagree about a figure. What is the strongest next step?","Check their methods, dates and underlying evidence","Choose the larger number automatically","Ignore both sources permanently","Repeat the first number without checking"],
    "94":["A passage says: The backup completed, but restoration has not been tested. What remains uncertain?","Whether the backup can be restored successfully","Whether a backup process completed","Whether restoration testing is still needed","Whether the passage mentions a backup"],
    "95":["A survey includes only students who attended a coding club. Which limitation matters when generalizing to all students?","The sample may overrepresent interest in coding","Every respondent must be dishonest","All other students have identical interests","Sampling methods never affect conclusions"],
    "96":["Which statement distinguishes correlation from causation?","Variables can move together without one causing the other","Correlation always proves causation","Causation never involves an association","Every association is random by definition"],
    "97":["A program should accept ages from 18 through 25 inclusive. Which condition is correct?","age >= 18 AND age <= 25","age > 18 AND age < 25","age < 18 AND age > 25","age = 18 AND age = 25"],
    "98":["Which check best detects whether a computed average is plausible?","Compare it with the minimum and maximum input values","Assume every average must equal zero","Ignore the input values","Round every input to one"],
    "99":["A table contains duplicated student IDs. What should happen before counting unique students?","Identify duplicates and count distinct valid IDs","Count every row as a different person","Delete every student record","Change every ID to the same value"],
    "100":["Which explanation makes a calculation easiest to verify?","State the inputs, formula, steps and units","Give only an unexplained answer","Hide the source values","Replace the arithmetic with an opinion"]
  }$items$::jsonb;
BEGIN
  PERFORM id FROM public.applicants
    WHERE id BETWEEN 'APP-2027-900001' AND 'APP-2027-900200' FOR UPDATE;
  IF (SELECT count(*) FROM public.applicants
    WHERE id BETWEEN 'APP-2027-900001' AND 'APP-2027-900200') <> 200 THEN
    RAISE EXCEPTION 'The original 200 applicants must exist before adding this batch.';
  END IF;
  IF (SELECT count(*) FROM public.applicants
    WHERE id BETWEEN 'APP-2027-900001' AND 'APP-2027-900200'
      AND chosen_course = 'BS Computer Science') <> 50 THEN
    RAISE EXCEPTION 'Expected the original 50 BSCS applicants.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.applicants
    WHERE id BETWEEN 'APP-2027-900201' AND 'APP-2027-900300') THEN
    RAISE EXCEPTION 'One or more of the 100 new applicant IDs already exist. Nothing was changed.';
  END IF;
  SELECT * INTO v_course FROM public.courses
    WHERE id = 'CRS-BSCS' AND name = 'BS Computer Science' AND is_active;
  IF NOT FOUND THEN RAISE EXCEPTION 'Active CRS-BSCS course is required.'; END IF;
  SELECT * INTO v_test FROM public.admission_tests WHERE id = 'test_bscs_2027' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Existing test_bscs_2027 was not found.'; END IF;
  IF NOT v_test.is_active OR v_test.status <> 'published' OR NOT v_test.for_course_faculty
    OR lower(btrim(v_test.subject)) <> lower(v_course.name)
    OR (nullif(btrim(v_test.course_id), '') IS NOT NULL AND v_test.course_id <> v_course.id)
    OR NOT EXISTS (SELECT 1 FROM public.faculty_users f
      WHERE lower(btrim(f.email)) = lower(btrim(v_test.created_by)) AND f.is_active
        AND (f.course_faculty OR f.role = 'Course Faculty')
        AND (f.course_id = v_course.id OR (nullif(btrim(f.course_id), '') IS NULL
          AND lower(f.email) = 'bscs.faculty@jdjs.edu'))) THEN
    RAISE EXCEPTION 'The existing BSCS test must be published, active and owned by assigned BSCS faculty.';
  END IF;
  -- Replacing a shared question set must not invalidate unrelated applicants' work.
  IF EXISTS (SELECT 1 FROM public.admission_test_responses r
    WHERE r.test_id = v_test.id AND NOT EXISTS (
      SELECT 1 FROM public.applicants a WHERE a.id = r.applicant_id
        AND a.id BETWEEN 'APP-2027-900001' AND 'APP-2027-900200'
        AND a.chosen_course = 'BS Computer Science'))
    OR EXISTS (SELECT 1 FROM public.exam_results e
      WHERE e.test_id = v_test.id AND NOT EXISTS (
        SELECT 1 FROM public.applicants a WHERE a.id = e.applicant_id
          AND a.id BETWEEN 'APP-2027-900001' AND 'APP-2027-900200'
          AND a.chosen_course = 'BS Computer Science')) THEN
    RAISE EXCEPTION 'The BSCS test has attempts/results outside the generated BSCS group. Preserve those test versions before replacing its questions.';
  END IF;

  FOR v_i IN 1..100 LOOP
    v_s := 1 + (v_i - 1) / 20;
    v_j := 1 + mod(v_i - 1, 20);
    IF v_j = 1 THEN
      v_questions := v_questions || jsonb_build_array(jsonb_build_object(
        'id', 'bscs_2027_sec' || v_s, 'type', 'section_break',
        'title', 'Section ' || v_s || ': ' || v_sections[v_s],
        'description', 'Answer all 20 questions. Each question is worth one point.',
        'required', false, 'points', 0, 'options', '[]'::jsonb,
        'correctOptionIds', '[]'::jsonb, 'links', '[]'::jsonb,
        'sectionTimeLimitMinutes', 18, 'sectionTimeLimitSeconds', 0));
    END IF;
    v_item := v_static -> v_i::text;
    IF v_item IS NOT NULL THEN
      v_title := v_item ->> 0;
      v_correct := v_item ->> 1;
      v_wrong1 := v_item ->> 2; v_wrong2 := v_item ->> 3; v_wrong3 := v_item ->> 4;
    ELSE
      v_n := 1 + mod(v_j - 1, 5);
      CASE
        WHEN v_s = 1 AND v_j <= 5 THEN
          v_value := v_n + 2;
          v_title := 'Solve for x: ' || (v_n + 1) || 'x + ' || (v_n + 3) || ' = '
            || ((v_n + 1) * v_value + v_n + 3) || '.';
        WHEN v_s = 1 AND v_j <= 10 THEN
          v_value := v_n * (10 + 2 * v_n);
          v_title := 'What is ' || (v_n * 10) || ' percent of ' || (100 + 20 * v_n) || '?';
        WHEN v_s = 1 AND v_j <= 15 THEN
          v_value := 3 * v_n + 5 * (v_n + 2);
          v_title := 'An arithmetic sequence starts at ' || (3 * v_n)
            || ' and increases by ' || (v_n + 2) || '. What is its sixth term?';
        WHEN v_s = 1 THEN
          v_value := 2 * v_n + 3;
          v_title := 'Find the mean of ' || (2 * v_n) || ', ' || (2 * v_n + 3)
            || ' and ' || (2 * v_n + 6) || '.';
        WHEN v_s = 2 AND v_j BETWEEN 5 AND 8 THEN
          v_n := v_j - 4; v_value := v_n + 9;
          v_title := 'Set A has ' || (v_n + 4) || ' elements, B has ' || (v_n + 6)
            || ', and their intersection has ' || (v_n + 1) || '. How many elements are in their union?';
        WHEN v_s = 2 AND v_j BETWEEN 9 AND 12 THEN
          v_n := v_j - 6; v_value := power(2, v_n)::integer;
          v_title := 'How many subsets does a set of ' || v_n || ' distinct elements have?';
        WHEN v_s = 2 AND v_j BETWEEN 13 AND 16 THEN
          v_n := v_j - 10; v_value := v_n * (v_n - 1) / 2;
          v_title := 'How many edges does a complete simple undirected graph with ' || v_n || ' vertices have?';
        WHEN v_s = 2 THEN
          v_n := v_j - 16;
          v_title := 'A bag contains ' || v_n || ' red balls and 4 blue balls. What is the probability of drawing a red ball once?';
          v_correct := v_n || '/' || (v_n + 4);
          v_wrong1 := (v_n + 1) || '/' || (v_n + 4);
          v_wrong2 := (v_n + 2) || '/' || (v_n + 4);
          v_wrong3 := (v_n + 3) || '/' || (v_n + 4);
        WHEN v_s = 3 AND v_j <= 5 THEN
          v_n := v_n + 2; v_value := v_n * (v_n + 1) / 2;
          v_title := 'Pseudocode sets total = 0, then adds each integer from 1 through '
            || v_n || ' inclusive. What is total at the end?';
        WHEN v_s = 3 AND v_j <= 10 THEN
          v_value := 2 * v_n + 4;
          v_title := 'Using zero-based indexing, nums = [' || v_n || ', ' || (v_n + 2)
            || ', ' || (v_n + 4) || ', ' || (v_n + 6) || ']. What is nums[2] + nums[0]?';
        WHEN v_s = 3 THEN
          v_n := v_n + 1; v_value := v_n;
          v_title := 'Set x = 1 and count = 0. While x < ' || power(2, v_n)::integer
            || ', double x and increment count. What is the final count?';
        WHEN v_s = 4 AND v_j <= 5 THEN
          v_value := 1024 * v_n;
          v_title := 'Using 1 KiB = 1024 bytes, how many bytes are in ' || v_n || ' KiB?';
        WHEN v_s = 4 AND v_j <= 10 THEN
          v_n := v_n + 1; v_value := 8 * v_n;
          v_title := 'How many bits are in ' || v_n || ' bytes, using 8 bits per byte?';
        WHEN v_s = 4 THEN
          v_n := v_n + 2; v_value := power(2, v_n)::integer;
          v_title := 'How many distinct bit patterns can be represented using exactly ' || v_n || ' bits?';
        WHEN v_s = 5 AND v_j <= 5 THEN
          v_value := 45 + 5 * v_n;
          v_title := 'A table lists 200 submitted applications; ' || (90 + 10 * v_n)
            || ' are complete. What percentage are complete? Enter the number without a percent sign.';
        WHEN v_s = 5 THEN
          v_value := 2 * v_n + 6;
          v_title := 'Four response times are ' || (2 * v_n) || ', ' || (2 * v_n + 4)
            || ', ' || (2 * v_n + 8) || ' and ' || (2 * v_n + 12) || ' milliseconds. What is their mean in milliseconds?';
      END CASE;
      IF NOT (v_s = 2 AND v_j >= 17) THEN
        v_correct := v_value::text; v_wrong1 := (v_value + 1)::text;
        v_wrong2 := (v_value + 2)::text; v_wrong3 := (v_value - 1)::text;
      END IF;
    END IF;
    v_item := jsonb_build_array(v_correct, v_wrong1, v_wrong2, v_wrong3);
    v_slot := mod(v_i * 3 + v_s, 4);
    v_options := '[]'::jsonb;
    FOR v_k IN 0..3 LOOP
      v_options := v_options || jsonb_build_array(jsonb_build_object(
        'id', 'opt_' || chr(97 + v_k), 'text', v_item ->> mod(v_k - v_slot + 4, 4)));
    END LOOP;
    v_questions := v_questions || jsonb_build_array(jsonb_build_object(
      'id', 'bscs_2027_s' || v_s || '_q' || lpad(v_j::text, 2, '0'),
      'type', 'multiple_choice', 'title', v_title, 'required', true,
      'points', 1, 'options', v_options,
      'correctOptionIds', jsonb_build_array('opt_' || chr(97 + v_slot)),
      'links', '[]'::jsonb, 'shuffleOptions', false));
  END LOOP;
  IF jsonb_array_length(v_questions) <> 105 THEN
    RAISE EXCEPTION 'Expected 100 questions and five section breaks.';
  END IF;
  UPDATE public.admission_tests SET config = config || jsonb_build_object(
    'id', id, 'title', title, 'subject', subject, 'status', status,
    'description', 'BS Computer Science entrance examination: five sections, 100 questions and 100 total points.',
    'timeLimitMinutes', 90, 'timeLimitSeconds', 0, 'passingPercentage', 70,
    'autoGrade', true, 'shuffleQuestions', false, 'shuffleOptions', false,
    'showScoreImmediately', true, 'allowBackNavigation', true, 'showProgressBar', true,
    'createdBy', created_by, 'forCourseFaculty', true, 'courseId', 'CRS-BSCS',
    'questions', v_questions, 'updatedAt', now()), updated_at = now()
  WHERE id = 'test_bscs_2027';

  FOR v_i IN 201..300 LOOP
    v_id := 'APP-' || v_year || '-' || (900000 + v_i);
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
    v_course_id := 'CRS-BSCS';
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
  END LOOP;
END;
$extend_bscs$;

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
  v_paths jsonb[];
  v_path jsonb;
  v_possible_scores integer[];
  v_sum integer;
  v_credit integer;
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
    WHERE id BETWEEN 'APP-2027-900001' AND 'APP-2027-900300' FOR UPDATE;
  IF (SELECT count(*) FROM public.applicants
      WHERE id BETWEEN 'APP-2027-900001' AND 'APP-2027-900300') <> 300 THEN
    RAISE EXCEPTION 'Expected all 300 applicants. Run insert_200_applicants.sql first.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.applicants a
    LEFT JOIN public.applicant_credentials c ON c.applicant_id = a.id
    LEFT JOIN public.courses cr ON cr.name = a.chosen_course AND cr.is_active
    WHERE a.id BETWEEN 'APP-2027-900001' AND 'APP-2027-900300'
      AND (NOT a.is_active OR NOT a.credentials_submitted OR c.id IS NULL
        OR c.status <> 'Submitted' OR c.metadata @> '{"synthetic":true}'::jsonb
        OR cr.id IS NULL OR a.program IS DISTINCT FROM a.chosen_course
        OR cr.minimum_gpa < 0 OR cr.minimum_gpa > 4)
  ) THEN
    RAISE EXCEPTION 'All applicants need active chosen courses and submitted credential records before approval.';
  END IF;
  IF (SELECT count(*) FROM public.applicants
      WHERE id BETWEEN 'APP-2027-900001' AND 'APP-2027-900300'
      AND chosen_course = 'BS Computer Science') <> 150 THEN
    RAISE EXCEPTION 'Expected exactly 150 Computer Science applicants.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.admission_tests
    WHERE id = v_general_id AND is_active AND status = 'published' AND NOT for_course_faculty) THEN
    RAISE EXCEPTION 'General admission test % must exist, be active and be published.', v_general_id;
  END IF;

  FOR v_course IN
    SELECT DISTINCT cr.id, cr.name FROM public.courses cr
    JOIN public.applicants a ON a.chosen_course = cr.name
    WHERE a.id BETWEEN 'APP-2027-900001' AND 'APP-2027-900300'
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
    WHERE a.id BETWEEN 'APP-2027-900001' AND 'APP-2027-900300' ORDER BY a.id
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
      -- Find attainable scores with the actual per-question point weights.
      -- Store a complete immutable allocation for each reachable score. Automatic
      -- questions allow zero/full credit; manual questions allow partial credit.
      v_paths := array_fill(NULL::jsonb, ARRAY[v_total + 1], ARRAY[0]);
      v_paths[0] := '{}'::jsonb;
      FOR v_q IN SELECT value FROM jsonb_array_elements(v_questions)
        ORDER BY md5(v_app.id || ':' || v_test.id || ':' || (value ->> 'id'))
      LOOP
        IF v_q ->> 'type' = 'section_break' THEN CONTINUE; END IF;
        v_kind := v_q ->> 'type';
        v_points := (v_q ->> 'points')::integer;
        v_manual := coalesce((v_test.config ->> 'autoGrade')::boolean, true) = false
          OR v_kind IN ('paragraph','linear_scale')
          OR (v_kind = 'short_answer' AND btrim(coalesce(v_q ->> 'correctTextAnswer', '')) = '')
          OR (v_kind IN ('multiple_choice','checkboxes','dropdown','true_false')
            AND jsonb_array_length(v_q -> 'correctOptionIds') = 0);
        IF v_points > 0 THEN
          FOR v_sum IN REVERSE v_total..0 LOOP
            IF v_paths[v_sum] IS NOT NULL THEN
              FOR v_credit IN REVERSE v_points..1 LOOP
                IF (v_manual OR v_credit = v_points) AND v_sum + v_credit <= v_total
                  AND v_paths[v_sum + v_credit] IS NULL THEN
                  v_paths[v_sum + v_credit] := v_paths[v_sum]
                    || jsonb_build_object(v_q ->> 'id', v_credit);
                END IF;
              END LOOP;
            END IF;
          END LOOP;
        END IF;
      END LOOP;
      v_floor := ceil(v_total * greatest(v_app.minimum_gpa / 4, 0.70))::integer;
      SELECT array_agg(s ORDER BY s) INTO v_possible_scores
      FROM generate_series(v_floor, v_total - 1) AS scores(s)
      WHERE v_paths[s] IS NOT NULL;
      IF coalesce(cardinality(v_possible_scores), 0) = 0 THEN
        -- Some very short/coarsely weighted existing tests can only qualify
        -- with full points. Do not invent an unattainable fractional auto score.
        v_possible_scores := ARRAY[v_total];
      END IF;
      v_target := v_possible_scores[1 + mod(v_i * 13 + length(v_test.id) * 7,
        cardinality(v_possible_scores))];
      v_path := v_paths[v_target];
      IF v_path IS NULL THEN RAISE EXCEPTION 'No attainable allocation for test %.', v_test.id; END IF;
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
        v_earned := coalesce((v_path ->> v_question_id)::integer, 0);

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
  WHERE id BETWEEN 'APP-2027-900001' AND 'APP-2027-900300';

  IF v_done <> v_expected OR v_done < 600 OR EXISTS (
    SELECT 1 FROM public.applicants a
    WHERE a.id BETWEEN 'APP-2027-900001' AND 'APP-2027-900300'
      AND NOT EXISTS (SELECT 1 FROM public.admission_test_responses r
        JOIN public.exam_results e ON e.response_id = r.id
        WHERE r.applicant_id = a.id AND r.for_course_faculty AND r.is_active
          AND e.status = 'Released' AND e.is_active AND e.qualified)
  ) THEN
    RAISE EXCEPTION 'Completion validation failed. The entire transaction has been rolled back.';
  END IF;
  RAISE NOTICE 'Approved 300 applicants in both faculty workflows; generated/updated % graded attempts using existing tests only.',
    v_done;
END;
$faculty_completion$;

-- Final checks and summary run before COMMIT, so failures undo the whole script.
DO $validate_batch$
BEGIN
  IF (SELECT count(*) FROM public.applicants
    WHERE id BETWEEN 'APP-2027-900201' AND 'APP-2027-900300') <> 100
    OR (SELECT count(*) FROM public.applicants
      WHERE id BETWEEN 'APP-2027-900001' AND 'APP-2027-900300'
        AND chosen_course = 'BS Computer Science') <> 150
    OR (SELECT count(*) FROM public.applicant_credentials
      WHERE applicant_id BETWEEN 'APP-2027-900001' AND 'APP-2027-900300') <> 300
    OR (SELECT count(*) FROM public.exam_results
      WHERE applicant_id BETWEEN 'APP-2027-900001' AND 'APP-2027-900300'
        AND test_id = 'test_bscs_2027' AND total_possible_points = 100 AND total_score < 100
        AND status = 'Released' AND is_active) <> 150 THEN
    RAISE EXCEPTION 'Expected 100 new applicants, 150 BSCS applicants, 300 credentials, and 150 non-perfect BSCS results.';
  END IF;
END;
$validate_batch$;

SELECT a.chosen_course AS course, count(*) AS applicants,
  count(*) FILTER (WHERE a.id BETWEEN 'APP-2027-900201' AND 'APP-2027-900300') AS newly_added,
  count(*) FILTER (WHERE a.status = 'Verified & Approved'
    AND a.course_review_status = 'Verified & Approved') AS approved_by_both
FROM public.applicants a
WHERE a.id BETWEEN 'APP-2027-900001' AND 'APP-2027-900300'
GROUP BY a.chosen_course ORDER BY applicants DESC, course;

SELECT t.title, r.for_course_faculty, count(*) AS responses,
  min(e.total_score) AS lowest_score, max(e.total_score) AS highest_score,
  max(e.total_possible_points) AS possible_points,
  count(DISTINCT e.total_score) AS distinct_scores,
  count(*) FILTER (WHERE e.total_score = e.total_possible_points) AS perfect_scores
FROM public.admission_test_responses r JOIN public.exam_results e ON e.response_id = r.id
JOIN public.admission_tests t ON t.id = r.test_id
WHERE r.applicant_id BETWEEN 'APP-2027-900001' AND 'APP-2027-900300'
GROUP BY t.id, t.title, r.for_course_faculty ORDER BY r.for_course_faculty, t.title;
COMMIT;
