import Image from "next/image";
import Link from "next/link";

export default function PrivacyPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white text-[#132337]">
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
          <Link
            href="/apply"
            className="text-sm font-semibold text-[#132337] border border-[#132337]/20 rounded-md px-3.5 py-1.5 hover:bg-[#132337] hover:text-white transition-colors"
          >
            Back to Admissions
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-8 py-14">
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
          <section>
            <h2 className="font-serif text-xl font-semibold text-[#132337]">
              1. Collection of Personal &amp; Sensitive Information
            </h2>
            <p className="mt-2">
              JDJS University collects personal and sensitive personal
              information necessary for college admissions, academic evaluation,
              and regulatory reporting to the Commission on Higher Education
              (CHED). This includes your full name, date of birth, contact
              details, parent and guardian information, Learner Reference Number
              (LRN), Form 138/137 records, and PSA Birth Certificate.
            </p>
          </section>

          <section>
            <h2 className="font-serif text-xl font-semibold text-[#132337]">
              2. Purpose &amp; Lawful Basis of Processing
            </h2>
            <p className="mt-2">
              Your data is processed solely for legitimate educational and
              administrative purposes, including entrance examination
              scheduling, identity verification, scholarship assessment,
              enrollment processing, and compliance with statutory obligations
              under Philippine law.
            </p>
          </section>

          <section>
            <h2 className="font-serif text-xl font-semibold text-[#132337]">
              3. Data Security &amp; Retention
            </h2>
            <p className="mt-2">
              JDJS University implements organizational, physical, and technical
              safeguards to protect applicant records against unauthorized
              access, alteration, or disclosure. Applicant records are retained
              only for as long as necessary to fulfill admissions and archival
              requirements under university and CHED retention schedules.
            </p>
          </section>

          <section>
            <h2 className="font-serif text-xl font-semibold text-[#132337]">
              4. Rights of Data Subjects
            </h2>
            <p className="mt-2">
              Under the Data Privacy Act of 2012, you have the right to be
              informed, to access and correct inaccurate records, to object to
              unauthorized processing, and to file a complaint with the National
              Privacy Commission (NPC) or the JDJS University Data Protection
              Officer at <span className="font-semibold">dpo@jdjs.edu</span>.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
