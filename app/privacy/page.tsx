import Image from "next/image";
import Link from "next/link";
import { PublicPolicyDocument } from "@/app/components/PublicPolicyDocument";

export default function PrivacyPage() {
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
              href="/terms"
              className="text-xs sm:text-sm font-semibold text-[#132337]/75 hover:text-[#132337] px-2 py-1.5"
            >
              Terms &amp; Conditions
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
        <PublicPolicyDocument document="privacy_policy" title="Privacy Policy">
        <div className="rounded-2xl bg-white border-t-8 border-t-[#d4a037] border border-[#132337]/10 p-6 sm:p-10 shadow-sm">
          <p className="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold">
            Data Protection &amp; Compliance
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#132337]">
            Privacy Policy
          </h1>
          <p className="mt-2 text-xs text-[#132337]/60">
            In compliance with Republic Act No. 10173 (Data Privacy Act of 2012)
            • JDJS University Data Protection Office
          </p>

          <div className="mt-8 space-y-6 text-sm text-[#132337]/85 leading-relaxed">
            <section className="rounded-xl bg-[#f4f6f9]/60 p-4 border border-[#132337]/10">
              <h2 className="font-serif text-lg font-semibold text-[#132337]">
                1. Commitment to Data Privacy
              </h2>
              <p className="mt-1.5">
                JDJS University respects your fundamental right to privacy and
                processes all applicant information in strict compliance with
                Republic Act No. 10173 (the Data Privacy Act of 2012), its
                Implementing Rules and Regulations, and issuances of the
                National Privacy Commission (NPC).
              </p>
            </section>

            <section>
              <h2 className="font-serif text-xl font-semibold text-[#132337]">
                2. Information We Collect
              </h2>
              <ul className="mt-2 list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Identity &amp; Contact Information:</strong> Full
                  name, sex, date of birth, mobile number, email address, and
                  preferred degree program.
                </li>
                <li>
                  <strong>Authentication Credentials:</strong> Encrypted/salted
                  password hashes and account status flags managed securely via
                  our authentication provider. We never store plaintext
                  passwords.
                </li>
                <li>
                  <strong>Academic &amp; Admissions Records:</strong> Parent and
                  guardian details, Learner Reference Number (LRN), Form
                  138/137 records, PSA Birth Certificate, Good Moral Certificate,
                  and entrance examination responses.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="font-serif text-xl font-semibold text-[#132337]">
                3. Purpose &amp; Lawful Basis of Processing
              </h2>
              <p className="mt-2">
                Your data is processed solely for legitimate educational,
                admissions, and administrative purposes, including identity
                verification, entrance examination administration and grading,
                scholarship evaluation, enrollment processing, and regulatory
                reporting to the Commission on Higher Education (CHED).
              </p>
            </section>

            <section>
              <h2 className="font-serif text-xl font-semibold text-[#132337]">
                4. Data Security, Access Controls &amp; Retention
              </h2>
              <p className="mt-2">
                JDJS University implements organizational, physical, and
                technical safeguards—including TLS encryption in transit,
                salted cryptographic password hashing, and database Row-Level
                Security (RLS)—to protect applicant records against
                unauthorized access, alteration, or disclosure. Applicant
                records are retained only for as long as necessary to fulfill
                admissions and archival requirements under university and CHED
                retention schedules.
              </p>
            </section>

            <section>
              <h2 className="font-serif text-xl font-semibold text-[#132337]">
                5. Rights of Data Subjects &amp; Contact
              </h2>
              <p className="mt-2">
                Under the Data Privacy Act of 2012, you have the right to be
                informed, to access and request correction of inaccurate
                records, to request account deactivation or erasure where
                applicable, and to file a complaint with the National Privacy
                Commission (NPC) or contact the JDJS University Data Protection
                Officer at{" "}
                <span className="font-semibold text-[#132337]">
                  dpo@jdjs.edu
                </span>
                .
              </p>
            </section>
          </div>
        </div>
        </PublicPolicyDocument>
      </main>
    </div>
  );
}
