import Image from "next/image";
import Link from "next/link";
import { PublicPolicyDocument } from "@/app/components/PublicPolicyDocument";

export default function TermsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#f4f6f9] text-[#132337]">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#132337]/10">
        <div className="max-w-5xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-[#162638] p-1 flex items-center justify-center">
              <Image
                src="/902388482_2035060637139785_7112406203382343773_n.png"
                alt="JDJS University Crest"
                width={36}
                height={36}
                className="h-full w-full object-contain"
              />
            </div>
            <span className="font-serif text-lg font-semibold text-[#132337]">
              JDJS University
            </span>
          </Link>
          <div className="flex items-center gap-2.5">
            <Link
              href="/privacy"
              className="text-xs sm:text-sm font-semibold text-[#132337]/75 hover:text-[#132337] px-2 py-1.5"
            >
              Privacy Policy
            </Link>
            <Link
              href="/apply"
              className="text-xs sm:text-sm font-semibold text-[#132337] border border-[#132337]/20 rounded-md px-3.5 py-1.5 hover:bg-[#132337] hover:text-white transition-colors"
            >
              Back to Admissions
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-8 py-12">
        <PublicPolicyDocument document="terms_and_conditions" title="Terms and Conditions">
        <div className="rounded-2xl bg-white border-t-8 border-t-[#132337] border border-[#132337]/10 p-6 sm:p-10 shadow-sm">
          <p className="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold">
            Legal &amp; Institutional Governance
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#132337]">
            Terms and Conditions
          </h1>
          <p className="mt-2 text-xs text-[#132337]/60">
            Effective Date: Academic Year 2027–2028 • Office of Admissions &amp;
            Legal Affairs, JDJS University
          </p>

          <div className="mt-8 space-y-6 text-sm text-[#132337]/85 leading-relaxed">
            <section className="rounded-xl bg-[#f4f6f9]/60 p-4 border border-[#132337]/10">
              <h2 className="font-serif text-lg font-semibold text-[#132337]">
                1. Acceptance of Terms
              </h2>
              <p className="mt-1.5">
                By accessing the JDJS Hub Admissions portal, creating an
                applicant account, or submitting any academic credential, test
                response, or personal record to JDJS University, you agree to be
                legally bound by these Terms and Conditions, our{" "}
                <Link
                  href="/privacy"
                  className="font-semibold text-[#132337] underline hover:text-[#d4a037]"
                >
                  Privacy Policy
                </Link>
                , and all applicable university policies and regulations.
              </p>
            </section>

            <section>
              <h2 className="font-serif text-xl font-semibold text-[#132337]">
                2. Applicant Account Security &amp; Registration Rules
              </h2>
              <ul className="mt-2 list-disc pl-5 space-y-1.5">
                <li>
                  Each applicant may maintain only one active admissions account
                  per valid email address. Automated, duplicate, or fraudulent
                  registrations are prohibited.
                </li>
                <li>
                  You are responsible for safeguarding your account password
                  (minimum 8 characters with uppercase, lowercase, numeric, and
                  special characters) and for all activities performed under
                  your credentials.
                </li>
                <li>
                  JDJS University reserves the right to deactivate or suspend
                  accounts that violate admissions policies or exhibit
                  suspicious activity.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="font-serif text-xl font-semibold text-[#132337]">
                3. Truthfulness of Credentials &amp; Academic Integrity
              </h2>
              <p className="mt-2">
                Applicants warrant that all information, transcripts (Form 138,
                Form 137 / SF10), PSA Birth Certificates, Certificates of Good
                Moral Character, and identification records submitted to JDJS
                University are genuine, accurate, and complete. Any
                falsification, misrepresentation, or submission of altered
                documents shall result in immediate disqualification, revocation
                of admission, or disciplinary expulsion, without prejudice to
                civil or criminal liability under applicable Philippine law.
              </p>
            </section>

            <section>
              <h2 className="font-serif text-xl font-semibold text-[#132337]">
                4. Online Admission Tests &amp; Examination Conduct
              </h2>
              <ul className="mt-2 list-disc pl-5 space-y-1.5">
                <li>
                  Timed entrance examinations begin immediately once started and
                  will automatically submit all recorded responses when the
                  countdown expires.
                </li>
                <li>
                  Applicants must complete examinations independently without
                  unauthorized assistance, external answer-sharing, or attempts
                  to bypass assessment controls.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="font-serif text-xl font-semibold text-[#132337]">
                5. Admissions Decisions &amp; Non-Refundable Fees
              </h2>
              <p className="mt-2">
                Submission of an application does not guarantee admission to any
                degree program. JDJS University reserves the right to evaluate
                applicants based on entrance assessments, academic standing, and
                program capacity. Application processing fees are non-refundable
                regardless of admission outcome or withdrawal.
              </p>
            </section>

            <section>
              <h2 className="font-serif text-xl font-semibold text-[#132337]">
                6. Limitation of Liability &amp; Portal Availability
              </h2>
              <p className="mt-2">
                JDJS University maintains the admissions portal on an &ldquo;as
                is&rdquo; and &ldquo;as available&rdquo; basis. To the fullest
                extent permitted by law, the University shall not be liable for
                indirect, incidental, or consequential damages arising from
                temporary system downtime, network interruptions, or user error
                during application submission.
              </p>
            </section>

            <section>
              <h2 className="font-serif text-xl font-semibold text-[#132337]">
                7. Governing Law &amp; Dispute Resolution
              </h2>
              <p className="mt-2">
                These Terms and Conditions shall be governed by and construed in
                accordance with the laws of the Republic of the Philippines. Any
                dispute, claim, or legal action arising out of or relating to
                university admissions or portal use shall be resolved exclusively
                before the competent courts of the Philippines, after exhausting
                internal administrative remedies with the JDJS University Office
                of the Registrar and Legal Counsel.
              </p>
            </section>
          </div>
        </div>
        </PublicPolicyDocument>
      </main>
    </div>
  );
}
