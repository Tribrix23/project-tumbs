"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HARDCODED_APPLICANTS, type HardcodedUser } from "@/lib/db";

const REQUIRED_DOCUMENTS = [
  {
    key: "form138",
    title: "Form 138 (SHS Report Card)",
    description: "Certified copy of Grade 11 & Grade 12 Senior High School grades.",
  },
  {
    key: "form137",
    title: "Form 137 / SF10 (Permanent Record)",
    description: "Official Senior High School Learner's Permanent Academic Record.",
  },
  {
    key: "psa",
    title: "PSA Birth Certificate",
    description: "Clear scanned copy of Philippine Statistics Authority Birth Certificate.",
  },
  {
    key: "goodMoral",
    title: "Certificate of Good Moral Character",
    description: "Issued by your Senior High School Principal or Guidance Office.",
  },
  {
    key: "idPhoto",
    title: "2x2 ID Picture (White Background)",
    description: "Recent formal studio photo in PNG or JPG format.",
  },
  {
    key: "shsDiploma",
    title: "SHS Diploma / Certificate of Graduation",
    description: "Or Certificate of Candidacy for Graduation if currently Grade 12.",
  },
];

export default function PortalPage() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [user, setUser] = useState<HardcodedUser>(HARDCODED_APPLICANTS[0]);
  const [uploadedFiles, setUploadedFiles] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fillTestCredentials = () => {
    const form = formRef.current;
    if (!form) return;

    const sampleTextValues = [
      "Roberto",
      "Reyes",
      "Dela Cruz",
      "Civil Engineer",
      "0917 234 5678",
      "123 Mabini St., Brgy. San Isidro, Makati City",
      "Maria",
      "Bautista",
      "Santos",
      "Public School Teacher",
      "0918 345 6789",
      "123 Mabini St., Brgy. San Isidro, Makati City",
      "2",
      "Maria S. Dela Cruz",
      "Mother",
      "0918 555 0192",
      "123 Mabini St., Brgy. San Isidro, Makati City",
      "Manila Science High School",
      "Taft Ave., Ermita, Manila",
      "136542180094",
      "94.25",
      "2027",
      "With High Honors",
    ];

    const inputs = form.querySelectorAll<HTMLInputElement>(
      'input[type="text"], input[type="tel"], input[type="number"]'
    );
    inputs.forEach((input, idx) => {
      if (sampleTextValues[idx] !== undefined) {
        input.value = sampleTextValues[idx];
      }
    });

    const selectDefaults = ["1st", "50k-100k", "science", "STEM"];
    const selects = form.querySelectorAll<HTMLSelectElement>("select");
    selects.forEach((select, idx) => {
      if (selectDefaults[idx]) {
        select.value = selectDefaults[idx];
      }
    });

    setUploadedFiles({
      form138: "Form138_DelaCruz_Juan.pdf",
      form137: "Form137_SF10_DelaCruz.pdf",
      psa: "PSA_BirthCert_DelaCruz.pdf",
      goodMoral: "GoodMoral_ManilaSci.pdf",
      idPhoto: "2x2_ID_DelaCruz.jpg",
      shsDiploma: "SHS_Certification_2027.pdf",
    });
  };

  useEffect(() => {
    setIsSubmitting(false);
    const resetSubmitting = () => setIsSubmitting(false);
    window.addEventListener("pageshow", resetSubmitting);
    window.addEventListener("popstate", resetSubmitting);

    const raw = sessionStorage.getItem("jdjs_applicant");
    if (raw) {
      try {
        setUser(JSON.parse(raw) as HardcodedUser);
      } catch {
        // fallback to default hardcoded applicant
      }
    }
    return () => {
      window.removeEventListener("pageshow", resetSubmitting);
      window.removeEventListener("popstate", resetSubmitting);
    };
  }, []);

  const handleLogout = () => {
    sessionStorage.removeItem("jdjs_applicant");
    router.push("/");
  };

  const handleFileChange = (key: string, fileName: string) => {
    setUploadedFiles((prev) => ({ ...prev, [key]: fileName }));
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    localStorage.setItem(`jdjs_form_completed_${user.email}`, "true");
    localStorage.setItem(
      "jdjs_submission",
      JSON.stringify({
        submittedAt: new Date().toISOString(),
        documentsCount: Object.keys(uploadedFiles).length,
        uploadedFiles,
      })
    );
    router.push("/dashboard");
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f6f9] text-[#132337]">
      {isSubmitting && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0c1826]/85 backdrop-blur-sm text-white">
          <div className="h-14 w-14 rounded-2xl bg-[#162638] p-2 shadow-xl ring-2 ring-[#d4a037] animate-pulse">
            <Image
              src="/902388482_2035060637139785_7112406203382343773_n.png"
              alt="JDJS University"
              width={40}
              height={40}
              className="h-full w-full object-contain"
            />
          </div>
          <p className="mt-3 text-xs uppercase tracking-[0.22em] text-[#d4a037] font-semibold">
            Saving Credentials &amp; Opening Student Portal...
          </p>
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-40 bg-white border-b border-[#132337]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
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
            <div>
              <span className="font-serif text-lg font-semibold text-[#132337] block leading-none">
                JDJS University
              </span>
              <span className="text-[10px] uppercase tracking-[0.18em] text-[#132337]/60">
                Applicant Credentials
              </span>
            </div>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="text-xs sm:text-sm font-semibold text-white bg-[#132337] hover:bg-[#0c1826] rounded-md px-4 py-2 transition-colors cursor-pointer"
          >
            Log Out
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-8 py-10 space-y-8">
        {/* Applicant Credential Section */}
        <section className="rounded-2xl bg-[#132337] text-white p-6 sm:p-8 shadow-lg">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold">
                Applicant Credentials
              </p>
              <h1 className="mt-1 font-serif text-2xl sm:text-3xl font-semibold">
                {user.firstName} {user.middleName} {user.lastName}
              </h1>
              <p className="mt-1 text-sm text-white/80">
                {user.program} • {user.intake}
              </p>
            </div>
            <div className="rounded-xl bg-white/10 px-5 py-3 text-xs space-y-1">
              <p>
                <span className="text-white/60">Status:</span>{" "}
                <span className="font-semibold text-[#d4a037]">
                  Applicant (Not Yet Enrolled)
                </span>
              </p>
              <p>
                <span className="text-white/60">Email:</span> {user.email}
              </p>
              <p>
                <span className="text-white/60">Mobile:</span> {user.mobile}
              </p>
            </div>
          </div>
        </section>

        {/* Additional Family, SHS & Philippine Document Requirements Form */}
        <form ref={formRef} onSubmit={handleSubmit} className="space-y-8">
          <div className="flex items-center justify-between rounded-xl bg-white px-5 py-3.5 border border-[#d4a037]/50 shadow-xs">
            <p className="text-xs text-[#132337]/75">
              Need to test quickly? Populate all family, SHS, and document fields
              automatically.
            </p>
            <button
              type="button"
              onClick={fillTestCredentials}
              className="shrink-0 rounded-md bg-[#d4a037] hover:bg-[#132337] text-[#0c1826] hover:text-white px-4 py-2 text-xs font-semibold transition-colors cursor-pointer"
            >
              Auto-fill Test Form
            </button>
          </div>
          {/* Family & Guardian Information */}
          <section className="rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-[#132337]/10 space-y-6">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-[#132337]">
                Family &amp; Guardian Information
              </h2>
              <p className="mt-1 text-xs text-[#132337]/65">
                Complete your parents&apos;, siblings&apos;, and legal guardian
                details for university records.
              </p>
            </div>

            {/* Father's Details */}
            <div className="pt-2 border-t border-[#132337]/10 space-y-4">
              <h3 className="text-xs uppercase tracking-[0.16em] font-bold text-[#132337]/70">
                Father&apos;s Information
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Father&apos;s First Name
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="e.g. Roberto"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Father&apos;s Middle Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Reyes"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Father&apos;s Last Name
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="e.g. Dela Cruz"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Father&apos;s Occupation
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="e.g. Civil Engineer"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Father&apos;s Contact No.
                  </label>
                  <input
                    required
                    type="tel"
                    placeholder="e.g. 0917 234 5678"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Father&apos;s Current Address
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="Street, Barangay, City, Province"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Mother's Details */}
            <div className="pt-4 border-t border-[#132337]/10 space-y-4">
              <h3 className="text-xs uppercase tracking-[0.16em] font-bold text-[#132337]/70">
                Mother&apos;s Information
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Mother&apos;s Maiden First Name
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="e.g. Maria"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Mother&apos;s Middle Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Bautista"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Mother&apos;s Maiden Last Name
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="e.g. Santos"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Mother&apos;s Occupation
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="e.g. Public School Teacher"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Mother&apos;s Contact No.
                  </label>
                  <input
                    required
                    type="tel"
                    placeholder="e.g. 0918 345 6789"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Mother&apos;s Current Address
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="Street, Barangay, City, Province"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Siblings & Guardian Details */}
            <div className="pt-4 border-t border-[#132337]/10 space-y-4">
              <h3 className="text-xs uppercase tracking-[0.16em] font-bold text-[#132337]/70">
                Siblings &amp; Legal Guardian
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Number of Siblings
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    max={20}
                    placeholder="e.g. 2"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Birth Order in Family
                  </label>
                  <select
                    required
                    defaultValue=""
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm bg-white focus:border-[#132337] focus:outline-none"
                  >
                    <option value="" disabled>
                      Please Select
                    </option>
                    <option value="1st">1st (Eldest / Only Child)</option>
                    <option value="2nd">2nd</option>
                    <option value="3rd">3rd</option>
                    <option value="4th+">4th or Younger</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Monthly Household Income
                  </label>
                  <select
                    required
                    defaultValue=""
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm bg-white focus:border-[#132337] focus:outline-none"
                  >
                    <option value="" disabled>
                      Please Select
                    </option>
                    <option value="below-25k">Below ₱25,000</option>
                    <option value="25k-50k">₱25,000 – ₱50,000</option>
                    <option value="50k-100k">₱50,001 – ₱100,000</option>
                    <option value="above-100k">Above ₱100,000</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Legal Guardian Full Name
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="e.g. Maria S. Dela Cruz"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Guardian Relationship
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="e.g. Mother / Aunt"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Guardian Contact No.
                  </label>
                  <input
                    required
                    type="tel"
                    placeholder="e.g. 0918 555 0192"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Guardian Current Address
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="Street, Barangay, City"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Senior High School Academic Background */}
          <section className="rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-[#132337]/10">
            <h2 className="font-serif text-2xl font-semibold text-[#132337]">
              Senior High School Academic Background
            </h2>
            <p className="mt-1 text-xs text-[#132337]/65">
              Required for High School to College transition under DepEd / CHED
              guidelines.
            </p>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  * Senior High School Name
                </label>
                <input
                  required
                  type="text"
                  placeholder="e.g. Manila Science High School"
                  className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  * Senior High School Address
                </label>
                <input
                  required
                  type="text"
                  placeholder="School Street, City, Province"
                  className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  * School Type
                </label>
                <select
                  required
                  defaultValue=""
                  className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm bg-white focus:border-[#132337] focus:outline-none"
                >
                  <option value="" disabled>
                    Please Select
                  </option>
                  <option value="public">Public High School</option>
                  <option value="private">Private High School</option>
                  <option value="science">Science High School</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  * Learner Reference Number (LRN)
                </label>
                <input
                  required
                  type="text"
                  placeholder="12-digit DepEd LRN"
                  className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  * SHS Track / Strand
                </label>
                <select
                  required
                  defaultValue=""
                  className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm bg-white focus:border-[#132337] focus:outline-none"
                >
                  <option value="" disabled>
                    Please Select
                  </option>
                  <option value="STEM">
                    STEM (Science, Technology, Engineering &amp; Mathematics)
                  </option>
                  <option value="ABM">
                    ABM (Accountancy, Business &amp; Management)
                  </option>
                  <option value="HUMSS">
                    HUMSS (Humanities &amp; Social Sciences)
                  </option>
                  <option value="GAS">GAS (General Academic Strand)</option>
                  <option value="TVL">
                    TVL (Technical-Vocational-Livelihood)
                  </option>
                  <option value="Arts">Arts &amp; Design</option>
                </select>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  * General Weighted Average (GWA)
                </label>
                <input
                  required
                  type="text"
                  placeholder="e.g. 92.5"
                  className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  * Year Graduated / Expected Graduation
                </label>
                <input
                  required
                  type="text"
                  placeholder="e.g. 2027"
                  className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Honors / Academic Awards
                </label>
                <input
                  type="text"
                  placeholder="e.g. With High Honors (Optional)"
                  className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Philippine College Required Documents */}
          <section className="rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-[#132337]/10">
            <h2 className="font-serif text-2xl font-semibold text-[#132337]">
              Required Philippine College Admission Documents
            </h2>
            <p className="mt-1 text-xs text-[#132337]/65">
              Upload your scanned documents (PDF, JPG, or PNG) for Registrar
              verification.
            </p>

            <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
              {REQUIRED_DOCUMENTS.map((doc) => {
                const fileName = uploadedFiles[doc.key];
                return (
                  <div
                    key={doc.key}
                    className="rounded-xl border border-[#132337]/15 p-4 flex flex-col justify-between gap-3 bg-[#f9fafb]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-[#132337]">
                          {doc.title}
                        </h3>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                            fileName
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {fileName ? "Attached" : "Required"}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#132337]/70">
                        {doc.description}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            handleFileChange(doc.key, file.name);
                          }
                        }}
                        className="text-xs text-[#132337]/80 file:mr-3 file:rounded-md file:border-0 file:bg-[#132337] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0c1826] cursor-pointer"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-md bg-[#132337] hover:bg-[#0c1826] text-white font-semibold text-sm px-6 py-2.5 transition-colors cursor-pointer disabled:opacity-75"
              >
                {isSubmitting
                  ? "Submitting..."
                  : "Save & Submit Credentials ›"}
              </button>
            </div>
          </section>
        </form>
      </main>
    </div>
  );
}
