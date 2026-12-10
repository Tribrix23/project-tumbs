BEGIN;

CREATE TABLE IF NOT EXISTS public.school_policy_documents (
  id text PRIMARY KEY DEFAULT 'jdjs' CHECK (id = 'jdjs'),
  maintenance text,
  equipment_borrowing text,
  club_events text,
  university_policy text,
  privacy_policy text,
  terms_and_conditions text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.school_policy_documents (id)
VALUES ('jdjs')
ON CONFLICT (id) DO NOTHING;

-- Carry forward legacy policy records when that directory exists.
DO $$
BEGIN
  IF to_regclass('public.school_policies') IS NOT NULL THEN
    WITH entries AS (
      SELECT id, area, effective_on,
        '## ' || name || E'\n\n' || '**Status** ' || status
        || COALESCE(' · Effective ' || effective_on::text, '')
        || E'\n\n' || policy_text AS markdown
      FROM public.school_policies
    ), legacy AS (
      SELECT
        string_agg(markdown, E'\n\n---\n\n' ORDER BY effective_on DESC NULLS LAST, id)
          FILTER (WHERE area = 'Maintenance') AS maintenance,
        string_agg(markdown, E'\n\n---\n\n' ORDER BY effective_on DESC NULLS LAST, id)
          FILTER (WHERE area = 'Equipment borrowing') AS equipment_borrowing,
        string_agg(markdown, E'\n\n---\n\n' ORDER BY effective_on DESC NULLS LAST, id)
          FILTER (WHERE area = 'Club events') AS club_events,
        string_agg(markdown, E'\n\n---\n\n' ORDER BY effective_on DESC NULLS LAST, id)
          FILTER (WHERE area = 'School-wide') AS university_policy
      FROM entries
    )
    UPDATE public.school_policy_documents AS current
    SET maintenance = COALESCE(current.maintenance, legacy.maintenance),
        equipment_borrowing = COALESCE(current.equipment_borrowing, legacy.equipment_borrowing),
        club_events = COALESCE(current.club_events, legacy.club_events),
        university_policy = COALESCE(current.university_policy, legacy.university_policy)
    FROM legacy
    WHERE current.id = 'jdjs';
  END IF;
END;
$$;

-- Seed empty columns with styled HTML for the School Management preview.
WITH defaults AS (
  SELECT
    $policy$<article class="rounded-2xl bg-white border-t-8 border-t-[#132337] border border-[#132337]/10 p-6 sm:p-10 shadow-sm">
<p class="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold">Institutional Governance</p>
<h1 class="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#132337]">Maintenance and Repairs</h1>
<p class="mt-2 text-xs text-[#132337]/60">Draft • JDJS University</p>
<div class="mt-8 space-y-6 text-sm text-[#132337]/85 leading-relaxed">
<section class="rounded-xl bg-[#f4f6f9]/60 p-4 border border-[#132337]/10"><h2 class="font-serif text-xl font-semibold text-[#132337]">1. Purpose and scope</h2>
<p class="mt-2">This draft covers requests to maintain or repair campus buildings, rooms, fixtures, and shared facilities.</p>
</section>
<section><h2 class="font-serif text-xl font-semibold text-[#132337]">2. Reporting a problem</h2>
<ul class="mt-2 list-disc pl-5 space-y-1.5">
<li>Identify the location, affected asset, and the issue observed.</li>
<li>Describe any immediate danger and whether the room or equipment can still be used.</li>
<li>Attach photos only when they can be taken safely and without exposing personal information.</li>
</ul>
<blockquote>
<p class="mt-2">Keep people away from an unsafe area and contact the appropriate campus office. A routine repair request is not an emergency response.</p>
</blockquote></section>
<section><h2 class="font-serif text-xl font-semibold text-[#132337]">3. Review and assignment</h2>
<p class="mt-2">The responsible office reviews the request, confirms the location, records the priority, and assigns the work to authorized personnel.</p>
</section>
<section><h2 class="font-serif text-xl font-semibold text-[#132337]">4. Completion</h2>
<p class="mt-2">Record the work performed, any follow-up needed, and the date the facility returns to service.</p>
</section>
</div>
</article>$policy$ AS maintenance,
    $policy$<article class="rounded-2xl bg-white border-t-8 border-t-[#132337] border border-[#132337]/10 p-6 sm:p-10 shadow-sm">
<p class="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold">Institutional Governance</p>
<h1 class="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#132337]">Equipment Borrowing</h1>
<p class="mt-2 text-xs text-[#132337]/60">Draft • JDJS University</p>
<div class="mt-8 space-y-6 text-sm text-[#132337]/85 leading-relaxed">
<section class="rounded-xl bg-[#f4f6f9]/60 p-4 border border-[#132337]/10"><h2 class="font-serif text-xl font-semibold text-[#132337]">1. Scope</h2>
<p class="mt-2">This draft covers borrowing university-owned equipment for approved academic, administrative, and organization activities.</p>
</section>
<section><h2 class="font-serif text-xl font-semibold text-[#132337]">2. Before borrowing</h2>
<ol class="mt-2 list-decimal pl-5 space-y-1.5">
<li>Identify the equipment, intended use, collection date, and requested return date.</li>
<li>Confirm availability with the custodian and wait for approval before collection.</li>
<li>Check the condition and accessories with the custodian at handover.</li>
</ol>
</section>
<section><h2 class="font-serif text-xl font-semibold text-[#132337]">3. During the loan</h2>
<ul class="mt-2 list-disc pl-5 space-y-1.5">
<li>Use the equipment for the approved purpose and follow handling instructions.</li>
<li>Keep it secure and report loss, damage, or a change of plans promptly.</li>
<li>Request an extension before the due date and wait for confirmation.</li>
</ul>
</section>
<section><h2 class="font-serif text-xl font-semibold text-[#132337]">4. Return</h2>
<p class="mt-2">Return the equipment and accessories to the assigned custodian for inspection. The custodian records the return and any follow-up.</p>
</section>
</div>
</article>$policy$ AS equipment_borrowing,
    $policy$<article class="rounded-2xl bg-white border-t-8 border-t-[#132337] border border-[#132337]/10 p-6 sm:p-10 shadow-sm">
<p class="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold">Institutional Governance</p>
<h1 class="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#132337]">Club Events</h1>
<p class="mt-2 text-xs text-[#132337]/60">Draft • JDJS University</p>
<div class="mt-8 space-y-6 text-sm text-[#132337]/85 leading-relaxed">
<section class="rounded-xl bg-[#f4f6f9]/60 p-4 border border-[#132337]/10"><h2 class="font-serif text-xl font-semibold text-[#132337]">1. Scope</h2>
<p class="mt-2">This draft covers events organized by recognized university clubs and student organizations.</p>
</section>
<section><h2 class="font-serif text-xl font-semibold text-[#132337]">2. Event proposal</h2>
<ul class="mt-2 list-disc pl-5 space-y-1.5">
<li>Provide the event purpose, responsible organizers, expected attendance, and proposed date and venue.</li>
<li>Identify equipment needs, accessibility arrangements, costs, and safety concerns.</li>
<li>Submit the proposal to the appropriate university office for review.</li>
</ul>
</section>
<section><h2 class="font-serif text-xl font-semibold text-[#132337]">3. Approval and delivery</h2>
<p class="mt-2">Confirm the venue, equipment, and approvals before announcing the event. Notify the reviewing office if the date, venue, or scope changes.</p>
</section>
<section><h2 class="font-serif text-xl font-semibold text-[#132337]">4. Closeout</h2>
<p class="mt-2">Return borrowed items, leave the venue ready for its next use, and submit the activity summary and any required supporting records.</p>
</section>
</div>
</article>$policy$ AS club_events,
    $policy$<article class="rounded-2xl bg-white border-t-8 border-t-[#132337] border border-[#132337]/10 p-6 sm:p-10 shadow-sm">
<p class="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold">Institutional Governance</p>
<h1 class="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#132337]">University Policy</h1>
<p class="mt-2 text-xs text-[#132337]/60">Draft • JDJS University</p>
<div class="mt-8 space-y-6 text-sm text-[#132337]/85 leading-relaxed">
<section class="rounded-xl bg-[#f4f6f9]/60 p-4 border border-[#132337]/10"><h2 class="font-serif text-xl font-semibold text-[#132337]">1. Purpose</h2>
<p class="mt-2">This draft describes common responsibilities for the use of shared campus spaces, equipment, and operational services.</p>
</section>
<section><h2 class="font-serif text-xl font-semibold text-[#132337]">2. Shared campus resources</h2>
<ul class="mt-2 list-disc pl-5 space-y-1.5">
<li>Respect published room schedules, book equipment with the responsible custodian, and report defects promptly.</li>
<li>Follow approved arrangements for activities that use campus facilities or involve university organizations.</li>
<li>Keep operational records accurate and share them only with people who need them for their work.</li>
</ul>
</section>
<section><h2 class="font-serif text-xl font-semibold text-[#132337]">3. Policy ownership</h2>
<p class="mt-2">The responsible university office should record the approved version, effective date, and review schedule before this draft is issued.</p>
</section>
</div>
</article>$policy$ AS university_policy,
    $policy$<article class="rounded-2xl bg-white border-t-8 border-t-[#d4a037] border border-[#132337]/10 p-6 sm:p-10 shadow-sm">
<p class="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold">Data Protection &amp; Compliance</p>
<h1 class="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#132337]">Privacy Policy</h1>
<p class="mt-2 text-xs text-[#132337]/60">In compliance with Republic Act No. 10173 (Data Privacy Act of 2012) • JDJS University Data Protection Office</p>
<div class="mt-8 space-y-6 text-sm text-[#132337]/85 leading-relaxed"><section class="rounded-xl bg-[#f4f6f9]/60 p-4 border border-[#132337]/10"><h2 class="font-serif text-lg font-semibold text-[#132337]">1. Commitment to Data Privacy</h2>
<p class="mt-1.5">JDJS University respects your fundamental right to privacy and processes all applicant information in strict compliance with Republic Act No. 10173 (the Data Privacy Act of 2012), its Implementing Rules and Regulations, and issuances of the National Privacy Commission (NPC).</p>
</section>
<section><h2 class="font-serif text-xl font-semibold text-[#132337]">2. Information We Collect</h2>
<ul class="mt-2 list-disc pl-5 space-y-1.5"><li><strong>Identity &amp; Contact Information:</strong> Full name, sex, date of birth, mobile number, email address, and preferred degree program.</li>
<li><strong>Authentication Credentials:</strong> Encrypted/salted password hashes and account status flags managed securely via our authentication provider. We never store plaintext passwords.</li>
<li><strong>Academic &amp; Admissions Records:</strong> Parent and guardian details, Learner Reference Number (LRN), Form 138/137 records, PSA Birth Certificate, Good Moral Certificate, and entrance examination responses.</li>
</ul>
</section>
<section><h2 class="font-serif text-xl font-semibold text-[#132337]">3. Purpose &amp; Lawful Basis of Processing</h2>
<p class="mt-2">Your data is processed solely for legitimate educational, admissions, and administrative purposes, including identity verification, entrance examination administration and grading, scholarship evaluation, enrollment processing, and regulatory reporting to the Commission on Higher Education (CHED).</p>
</section>
<section><h2 class="font-serif text-xl font-semibold text-[#132337]">4. Data Security, Access Controls &amp; Retention</h2>
<p class="mt-2">JDJS University implements organizational, physical, and technical safeguards—including TLS encryption in transit, salted cryptographic password hashing, and database Row-Level Security (RLS)—to protect applicant records against unauthorized access, alteration, or disclosure. Applicant records are retained only for as long as necessary to fulfill admissions and archival requirements under university and CHED retention schedules.</p>
</section>
<section><h2 class="font-serif text-xl font-semibold text-[#132337]">5. Rights of Data Subjects &amp; Contact</h2>
<p class="mt-2">Under the Data Privacy Act of 2012, you have the right to be informed, to access and request correction of inaccurate records, to request account deactivation or erasure where applicable, and to file a complaint with the National Privacy Commission (NPC) or contact the JDJS University Data Protection Officer at <span class="font-semibold text-[#132337]">dpo@jdjs.edu</span>.</p>
</section>
</div>
</article>$policy$ AS privacy_policy,
    $policy$<article class="rounded-2xl bg-white border-t-8 border-t-[#132337] border border-[#132337]/10 p-6 sm:p-10 shadow-sm">
<p class="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold">Legal &amp; Institutional Governance</p>
<h1 class="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#132337]">Terms and Conditions</h1>
<p class="mt-2 text-xs text-[#132337]/60">Effective Date: Academic Year 2027–2028 • Office of Admissions &amp; Legal Affairs, JDJS University</p>
<div class="mt-8 space-y-6 text-sm text-[#132337]/85 leading-relaxed"><section class="rounded-xl bg-[#f4f6f9]/60 p-4 border border-[#132337]/10"><h2 class="font-serif text-lg font-semibold text-[#132337]">1. Acceptance of Terms</h2>
<p class="mt-1.5">By accessing the JDJS Hub Admissions portal, creating an applicant account, or submitting any academic credential, test response, or personal record to JDJS University, you agree to be legally bound by these Terms and Conditions, our <a href="/privacy" class="font-semibold text-[#132337] underline hover:text-[#d4a037]">Privacy Policy</a>, and all applicable university policies and regulations.</p>
</section>
<section><h2 class="font-serif text-xl font-semibold text-[#132337]">2. Applicant Account Security &amp; Registration Rules</h2>
<ul class="mt-2 list-disc pl-5 space-y-1.5"><li>Each applicant may maintain only one active admissions account per valid email address. Automated, duplicate, or fraudulent registrations are prohibited.</li>
<li>You are responsible for safeguarding your account password (minimum 8 characters with uppercase, lowercase, numeric, and special characters) and for all activities performed under your credentials.</li>
<li>JDJS University reserves the right to deactivate or suspend accounts that violate admissions policies or exhibit suspicious activity.</li>
</ul>
</section>
<section><h2 class="font-serif text-xl font-semibold text-[#132337]">3. Truthfulness of Credentials &amp; Academic Integrity</h2>
<p class="mt-2">Applicants warrant that all information, transcripts (Form 138, Form 137 / SF10), PSA Birth Certificates, Certificates of Good Moral Character, and identification records submitted to JDJS University are genuine, accurate, and complete. Any falsification, misrepresentation, or submission of altered documents shall result in immediate disqualification, revocation of admission, or disciplinary expulsion, without prejudice to civil or criminal liability under applicable Philippine law.</p>
</section>
<section><h2 class="font-serif text-xl font-semibold text-[#132337]">4. Online Admission Tests &amp; Examination Conduct</h2>
<ul class="mt-2 list-disc pl-5 space-y-1.5"><li>Timed entrance examinations begin immediately once started and will automatically submit all recorded responses when the countdown expires.</li>
<li>Applicants must complete examinations independently without unauthorized assistance, external answer-sharing, or attempts to bypass assessment controls.</li>
</ul>
</section>
<section><h2 class="font-serif text-xl font-semibold text-[#132337]">5. Admissions Decisions &amp; Non-Refundable Fees</h2>
<p class="mt-2">Submission of an application does not guarantee admission to any degree program. JDJS University reserves the right to evaluate applicants based on entrance assessments, academic standing, and program capacity. Application processing fees are non-refundable regardless of admission outcome or withdrawal.</p>
</section>
<section><h2 class="font-serif text-xl font-semibold text-[#132337]">6. Limitation of Liability &amp; Portal Availability</h2>
<p class="mt-2">JDJS University maintains the admissions portal on an “as is” and “as available” basis. To the fullest extent permitted by law, the University shall not be liable for indirect, incidental, or consequential damages arising from temporary system downtime, network interruptions, or user error during application submission.</p>
</section>
<section><h2 class="font-serif text-xl font-semibold text-[#132337]">7. Governing Law &amp; Dispute Resolution</h2>
<p class="mt-2">These Terms and Conditions shall be governed by and construed in accordance with the laws of the Republic of the Philippines. Any dispute, claim, or legal action arising out of or relating to university admissions or portal use shall be resolved exclusively before the competent courts of the Philippines, after exhausting internal administrative remedies with the JDJS University Office of the Registrar and Legal Counsel.</p>
</section>
</div>
</article>$policy$ AS terms_and_conditions
)
UPDATE public.school_policy_documents AS docs
SET maintenance = COALESCE(docs.maintenance, defaults.maintenance),
    equipment_borrowing = COALESCE(docs.equipment_borrowing, defaults.equipment_borrowing),
    club_events = COALESCE(docs.club_events, defaults.club_events),
    university_policy = COALESCE(docs.university_policy, defaults.university_policy),
    privacy_policy = COALESCE(docs.privacy_policy, defaults.privacy_policy),
    terms_and_conditions = COALESCE(docs.terms_and_conditions, defaults.terms_and_conditions),
    updated_at = now()
FROM defaults
WHERE docs.id = 'jdjs'
  AND (docs.maintenance IS NULL
    OR docs.equipment_borrowing IS NULL
    OR docs.club_events IS NULL
    OR docs.university_policy IS NULL
    OR docs.privacy_policy IS NULL
    OR docs.terms_and_conditions IS NULL);

REVOKE ALL ON public.school_policy_documents FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON public.school_policy_documents TO service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
