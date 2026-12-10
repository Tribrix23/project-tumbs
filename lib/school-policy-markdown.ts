import type { PolicyKey } from "./school-policy-documents";

export const POLICY_MARKDOWN: Record<PolicyKey, string> = {
  maintenance: `## 1. Purpose and scope

This draft covers requests to maintain or repair campus buildings, rooms, fixtures, and shared facilities.

## 2. Reporting a problem

- Identify the location, affected asset, and the issue observed.
- Describe any immediate danger and whether the room or equipment can still be used.
- Attach photos only when they can be taken safely and without exposing personal information.

> Keep people away from an unsafe area and contact the appropriate campus office. A routine repair request is not an emergency response.

## 3. Review and assignment

The responsible office reviews the request, confirms the location, records the priority, and assigns the work to authorized personnel.

## 4. Completion

Record the work performed, any follow-up needed, and the date the facility returns to service.`,
  equipment_borrowing: `## 1. Scope

This draft covers borrowing university-owned equipment for approved academic, administrative, and organization activities.

## 2. Before borrowing

1. Identify the equipment, intended use, collection date, and requested return date.
2. Confirm availability with the custodian and wait for approval before collection.
3. Check the condition and accessories with the custodian at handover.

## 3. During the loan

- Use the equipment for the approved purpose and follow handling instructions.
- Keep it secure and report loss, damage, or a change of plans promptly.
- Request an extension before the due date and wait for confirmation.

## 4. Return

Return the equipment and accessories to the assigned custodian for inspection. The custodian records the return and any follow-up.`,
  club_events: `## 1. Scope

This draft covers events organized by recognized university clubs and student organizations.

## 2. Event proposal

- Provide the event purpose, responsible organizers, expected attendance, and proposed date and venue.
- Identify equipment needs, accessibility arrangements, costs, and safety concerns.
- Submit the proposal to the appropriate university office for review.

## 3. Approval and delivery

Confirm the venue, equipment, and approvals before announcing the event. Notify the reviewing office if the date, venue, or scope changes.

## 4. Closeout

Return borrowed items, leave the venue ready for its next use, and submit the activity summary and any required supporting records.`,
  university_policy: `## 1. Purpose

This draft describes common responsibilities for the use of shared campus spaces, equipment, and operational services.

## 2. Shared campus resources

- Respect published room schedules, book equipment with the responsible custodian, and report defects promptly.
- Follow approved arrangements for activities that use campus facilities or involve university organizations.
- Keep operational records accurate and share them only with people who need them for their work.

## 3. Policy ownership

The responsible university office should record the approved version, effective date, and review schedule before this draft is issued.`,
  privacy_policy: `## 1. Commitment to Data Privacy

JDJS University respects your fundamental right to privacy and processes all applicant information in strict compliance with Republic Act No. 10173 (the Data Privacy Act of 2012), its Implementing Rules and Regulations, and issuances of the National Privacy Commission (NPC).

## 2. Information We Collect

- **Identity & Contact Information:** Full name, sex, date of birth, mobile number, email address, and preferred degree program.
- **Authentication Credentials:** Encrypted/salted password hashes and account status flags managed securely via our authentication provider. We never store plaintext passwords.
- **Academic & Admissions Records:** Parent and guardian details, Learner Reference Number (LRN), Form 138/137 records, PSA Birth Certificate, Good Moral Certificate, and entrance examination responses.

## 3. Purpose & Lawful Basis of Processing

Your data is processed solely for legitimate educational, admissions, and administrative purposes, including identity verification, entrance examination administration and grading, scholarship evaluation, enrollment processing, and regulatory reporting to the Commission on Higher Education (CHED).

## 4. Data Security, Access Controls & Retention

JDJS University implements organizational, physical, and technical safeguards—including TLS encryption in transit, salted cryptographic password hashing, and database Row-Level Security (RLS)—to protect applicant records against unauthorized access, alteration, or disclosure. Applicant records are retained only for as long as necessary to fulfill admissions and archival requirements under university and CHED retention schedules.

## 5. Rights of Data Subjects & Contact

Under the Data Privacy Act of 2012, you have the right to be informed, to access and request correction of inaccurate records, to request account deactivation or erasure where applicable, and to file a complaint with the National Privacy Commission (NPC) or contact the JDJS University Data Protection Officer at **dpo@jdjs.edu**.`,
  terms_and_conditions: `## 1. Acceptance of Terms

By accessing the JDJS Hub Admissions portal, creating an applicant account, or submitting any academic credential, test response, or personal record to JDJS University, you agree to be legally bound by these Terms and Conditions, our [Privacy Policy](/privacy), and all applicable university policies and regulations.

## 2. Applicant Account Security & Registration Rules

- Each applicant may maintain only one active admissions account per valid email address. Automated, duplicate, or fraudulent registrations are prohibited.
- You are responsible for safeguarding your account password (minimum 8 characters with uppercase, lowercase, numeric, and special characters) and for all activities performed under your credentials.
- JDJS University reserves the right to deactivate or suspend accounts that violate admissions policies or exhibit suspicious activity.

## 3. Truthfulness of Credentials & Academic Integrity

Applicants warrant that all information, transcripts (Form 138, Form 137 / SF10), PSA Birth Certificates, Certificates of Good Moral Character, and identification records submitted to JDJS University are genuine, accurate, and complete. Any falsification, misrepresentation, or submission of altered documents shall result in immediate disqualification, revocation of admission, or disciplinary expulsion, without prejudice to civil or criminal liability under applicable Philippine law.

## 4. Online Admission Tests & Examination Conduct

- Timed entrance examinations begin immediately once started and will automatically submit all recorded responses when the countdown expires.
- Applicants must complete examinations independently without unauthorized assistance, external answer-sharing, or attempts to bypass assessment controls.

## 5. Admissions Decisions & Non-Refundable Fees

Submission of an application does not guarantee admission to any degree program. JDJS University reserves the right to evaluate applicants based on entrance assessments, academic standing, and program capacity. Application processing fees are non-refundable regardless of admission outcome or withdrawal.

## 6. Limitation of Liability & Portal Availability

JDJS University maintains the admissions portal on an “as is” and “as available” basis. To the fullest extent permitted by law, the University shall not be liable for indirect, incidental, or consequential damages arising from temporary system downtime, network interruptions, or user error during application submission.

## 7. Governing Law & Dispute Resolution

These Terms and Conditions shall be governed by and construed in accordance with the laws of the Republic of the Philippines. Any dispute, claim, or legal action arising out of or relating to university admissions or portal use shall be resolved exclusively before the competent courts of the Philippines, after exhausting internal administrative remedies with the JDJS University Office of the Registrar and Legal Counsel.`,
};
