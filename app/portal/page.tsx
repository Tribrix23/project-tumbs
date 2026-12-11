"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type HardcodedUser } from "@/lib/db";
import { useNavigationLoader } from "@/app/components/NavigationProvider";
import { CountryDropdown } from "./components/CountryDropdown";
import { ProvinceDropdown } from "./components/ProvinceDropdown";
import { CityDropdown } from "./components/CityDropdown";
import { BarangayDropdown } from "./components/BarangayDropdown";
import { PhoneNumberInput } from "@/app/components/PhoneNumberInput";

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


async function compressImageIfLarge(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size <= 1_200_000) {
    return file;
  }
  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.82)
    );
    if (!blob || blob.size >= file.size) return file;
    const baseName = file.name.replace(/\.[^.]+$/, "");
    return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export default function PortalPage() {
  const router = useRouter();
  const { navigateTo, isNavigating } = useNavigationLoader();
  const formRef = useRef<HTMLFormElement>(null);
  const [user, setUser] = useState<HardcodedUser | null>(null);
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [uploadedFiles, setUploadedFiles] = useState<Record<string, string>>({});
  const [selectedFileObjects, setSelectedFileObjects] = useState<
    Record<string, File>
  >({});
  const [uploadedPreviews, setUploadedPreviews] = useState<
    Record<string, string>
  >({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  // Applicant Address & Birth Place state
  const [currentAddr, setCurrentAddr] = useState({
    street: "",
    barangay: "",
    city: "",
    province: "",
    zipCode: "",
    country: "Philippines",
  });
  const [sameAsCurrent, setSameAsCurrent] = useState(false);
  const [permAddr, setPermAddr] = useState({
    street: "",
    barangay: "",
    city: "",
    province: "",
    zipCode: "",
    country: "Philippines",
  });
  const [birthAddr, setBirthAddr] = useState({
    city: "",
    province: "",
    country: "Philippines",
  });
  const [elemCountry, setElemCountry] = useState("Philippines");
  const [elemProvince, setElemProvince] = useState("");
  const [elemCity, setElemCity] = useState("");
  const [elemBarangay, setElemBarangay] = useState("");
  const [shsCountry, setShsCountry] = useState("Philippines");
  const [shsProvince, setShsProvince] = useState("");
  const [shsCity, setShsCity] = useState("");
  const [shsBarangay, setShsBarangay] = useState("");

  // Family & Guardian "Same as my Current Address" states
  const [fatherSameAsCurrent, setFatherSameAsCurrent] = useState(false);
  const [fatherAddress, setFatherAddress] = useState("");
  const [fatherContact, setFatherContact] = useState("");
  const [motherSameAsCurrent, setMotherSameAsCurrent] = useState(false);
  const [motherAddress, setMotherAddress] = useState("");
  const [motherContact, setMotherContact] = useState("");
  const [guardianSameAsCurrent, setGuardianSameAsCurrent] = useState(false);
  const [guardianAddress, setGuardianAddress] = useState("");
  const [guardianContact, setGuardianContact] = useState("");
  const draftLoadedRef = useRef(false);

  const formattedCurrentAddress = [
    currentAddr.street.trim(),
    currentAddr.barangay.trim() ? `Brgy. ${currentAddr.barangay.trim()}` : "",
    currentAddr.city.trim(),
    currentAddr.province.trim(),
    currentAddr.zipCode.trim(),
    currentAddr.country.trim(),
  ]
    .filter(Boolean)
    .join(", ");

  const effectivePermAddr = sameAsCurrent ? currentAddr : permAddr;
  const effectiveFatherAddress = fatherSameAsCurrent
    ? formattedCurrentAddress
    : fatherAddress;
  const effectiveMotherAddress = motherSameAsCurrent
    ? formattedCurrentAddress
    : motherAddress;
  const effectiveGuardianAddress = guardianSameAsCurrent
    ? formattedCurrentAddress
    : guardianAddress;

  useEffect(() => {
    const resetSubmitting = () => setIsSubmitting(false);
    const rafId = requestAnimationFrame(() => {
      resetSubmitting();
      const raw =
        localStorage.getItem("jdjs_applicant") ||
        sessionStorage.getItem("jdjs_applicant");
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as HardcodedUser & {
            credentialsSubmitted?: boolean;
          };
          if (
            parsed.credentialsSubmitted ||
            localStorage.getItem(`jdjs_form_completed_${parsed.email}`) ===
              "true"
          ) {
            router.replace("/dashboard");
            return;
          }
          // Fetch live applicant data from Supabase before showing profile
          const params = new URLSearchParams();
          if (parsed.id) params.set("id", parsed.id);
          if (parsed.email) params.set("email", parsed.email);
          fetch(`/api/portal/me?${params.toString()}`, { cache: "no-store" })
            .then(async (res) => {
              if (res.status === 401 || res.status === 403) {
                localStorage.removeItem("jdjs_applicant");
                sessionStorage.removeItem("jdjs_applicant");
                router.push("/login");
                return;
              }
              if (!res.ok) {
                setUser(parsed);
                return;
              }
              const json = (await res.json()) as {
                user?: HardcodedUser & { credentialsSubmitted?: boolean };
              };
              if (json.user) {
                setUser(json.user);
                localStorage.setItem(
                  "jdjs_applicant",
                  JSON.stringify(json.user)
                );
                sessionStorage.setItem(
                  "jdjs_applicant",
                  JSON.stringify(json.user)
                );
                if (json.user.credentialsSubmitted) {
                  localStorage.setItem(
                    `jdjs_form_completed_${json.user.email}`,
                    "true"
                  );
                  router.replace("/dashboard");
                } else {
                  localStorage.removeItem(
                    `jdjs_form_completed_${json.user.email}`
                  );
                }
              }
            })
            .catch(() => {
              setUser(parsed);
            })
            .finally(() => {
              setIsLoadingProfile(false);
            });
        } catch {
          setIsLoadingProfile(false);
          router.replace("/login");
        }
      } else {
        setIsLoadingProfile(false);
        router.replace("/login");
      }
    });
    window.addEventListener("pageshow", resetSubmitting);
    window.addEventListener("popstate", resetSubmitting);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("pageshow", resetSubmitting);
      window.removeEventListener("popstate", resetSubmitting);
    };
  }, []);

  const draftKey = user ? `jdjs_portal_draft_${user.id || user.email}` : null;

  const saveDraft = useCallback(() => {
    if (!draftKey || !draftLoadedRef.current) return;
    try {
      const fields: Record<string, string> = {};
      if (formRef.current) {
        const elements = formRef.current.elements;
        for (let i = 0; i < elements.length; i++) {
          const el = elements[i] as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
          if (!el.name) continue;
          if (el instanceof HTMLInputElement && (el.type === "file" || el.type === "hidden")) {
            continue;
          }
          fields[el.name] = el.value;
        }
      }
      localStorage.setItem(
        draftKey,
        JSON.stringify({
          fields,
          currentAddr,
          sameAsCurrent,
          permAddr,
          birthAddr,
          elemCountry,
          elemProvince,
          elemCity,
          elemBarangay,
          shsCountry,
          shsProvince,
          shsCity,
          shsBarangay,
          fatherSameAsCurrent,
          fatherAddress,
          fatherContact,
          motherSameAsCurrent,
          motherAddress,
          motherContact,
          guardianSameAsCurrent,
          guardianAddress,
          guardianContact,
        })
      );
    } catch {
      // Ignore storage quota / privacy errors
    }
  }, [
    draftKey,
    currentAddr,
    sameAsCurrent,
    permAddr,
    birthAddr,
    elemCountry,
    elemProvince,
    elemCity,
    elemBarangay,
    shsCountry,
    shsProvince,
    shsCity,
    shsBarangay,
    fatherSameAsCurrent,
    fatherAddress,
    fatherContact,
    motherSameAsCurrent,
    motherAddress,
    motherContact,
    guardianSameAsCurrent,
    guardianAddress,
    guardianContact,
  ]);

  // Restore saved draft from localStorage once profile is ready
  useEffect(() => {
    if (!draftKey || isLoadingProfile || draftLoadedRef.current) return;
    const rafId = requestAnimationFrame(() => {
      try {
        const raw = localStorage.getItem(draftKey);
        if (raw) {
          const d = JSON.parse(raw) as Record<string, unknown>;
          if (d.currentAddr && typeof d.currentAddr === "object") {
            setCurrentAddr((prev) => ({ ...prev, ...(d.currentAddr as Record<string, string>) }));
          }
          if (typeof d.sameAsCurrent === "boolean") setSameAsCurrent(d.sameAsCurrent);
          if (d.permAddr && typeof d.permAddr === "object") {
            setPermAddr((prev) => ({ ...prev, ...(d.permAddr as Record<string, string>) }));
          }
          if (d.birthAddr && typeof d.birthAddr === "object") {
            setBirthAddr((prev) => ({ ...prev, ...(d.birthAddr as Record<string, string>) }));
          }
          if (typeof d.elemCountry === "string") setElemCountry(d.elemCountry);
          if (typeof d.elemProvince === "string") setElemProvince(d.elemProvince);
          if (typeof d.elemCity === "string") setElemCity(d.elemCity);
          if (typeof d.elemBarangay === "string") setElemBarangay(d.elemBarangay);
          if (typeof d.shsCountry === "string") setShsCountry(d.shsCountry);
          if (typeof d.shsProvince === "string") setShsProvince(d.shsProvince);
          if (typeof d.shsCity === "string") setShsCity(d.shsCity);
          if (typeof d.shsBarangay === "string") setShsBarangay(d.shsBarangay);
          if (typeof d.fatherSameAsCurrent === "boolean") setFatherSameAsCurrent(d.fatherSameAsCurrent);
          if (typeof d.fatherAddress === "string") setFatherAddress(d.fatherAddress);
          if (typeof d.fatherContact === "string") setFatherContact(d.fatherContact);
          if (typeof d.motherSameAsCurrent === "boolean") setMotherSameAsCurrent(d.motherSameAsCurrent);
          if (typeof d.motherAddress === "string") setMotherAddress(d.motherAddress);
          if (typeof d.motherContact === "string") setMotherContact(d.motherContact);
          if (typeof d.guardianSameAsCurrent === "boolean") setGuardianSameAsCurrent(d.guardianSameAsCurrent);
          if (typeof d.guardianAddress === "string") setGuardianAddress(d.guardianAddress);
          if (typeof d.guardianContact === "string") setGuardianContact(d.guardianContact);

          if (d.fields && typeof d.fields === "object" && formRef.current) {
            const fields = d.fields as Record<string, string>;
            const elements = formRef.current.elements;
            for (let i = 0; i < elements.length; i++) {
              const el = elements[i] as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
              if (!el.name || !(el.name in fields)) continue;
              if (el instanceof HTMLInputElement && (el.type === "file" || el.type === "hidden")) {
                continue;
              }
              el.value = fields[el.name] ?? "";
            }
          }
        }
      } catch {
        // Ignore malformed draft
      } finally {
        draftLoadedRef.current = true;
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [draftKey, isLoadingProfile]);

  // Persist draft whenever controlled states change
  useEffect(() => {
    saveDraft();
  }, [saveDraft]);

  const handleLogout = async () => {
    try {
      const prefixes = [
        "jdjs_form_completed_",
        "jdjs_portal_draft_",
        "jdjs_verified_",
      ];
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && prefixes.some((p) => key.startsWith(p))) {
          localStorage.removeItem(key);
        }
      }
      localStorage.removeItem("jdjs_applicant");
      localStorage.removeItem("jdjs_submission");
      localStorage.removeItem("jdjs_exam_schedule");
      sessionStorage.removeItem("jdjs_applicant");
      sessionStorage.removeItem("jdjs_exam_schedule");
    } catch {
      // ignore storage errors
    }
    await fetch("/api/portal/class-schedule", { method: "DELETE", keepalive: true }).catch(() => {});
    router.push("/login");
  };

  const handleFileChange = (key: string, file: File) => {
    setUploadedFiles((prev) => ({ ...prev, [key]: file.name }));
    setSelectedFileObjects((prev) => ({ ...prev, [key]: file }));
    if (file.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setUploadedPreviews((prev) => ({
            ...prev,
            [key]: reader.result as string,
          }));
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting || !user) return;
    setSubmitError("");
    setIsSubmitting(true);

    try {
      const form = formRef.current;
      const fd = form ? new FormData(form) : new FormData();
      const getStr = (k: string) => String(fd.get(k) ?? "").trim();

      const addressInfo = {
        currentAddress: currentAddr,
        sameAsCurrent,
        permanentAddress: effectivePermAddr,
        birthAddress: birthAddr,
      };

      const familyInfo = {
        fatherFirstName: getStr("fatherFirstName"),
        fatherMiddleName: getStr("fatherMiddleName"),
        fatherLastName: getStr("fatherLastName"),
        fatherOccupation: getStr("fatherOccupation"),
        fatherContact: getStr("fatherContact"),
        fatherAddress: effectiveFatherAddress,
        fatherSameAsCurrent,
        motherFirstName: getStr("motherFirstName"),
        motherMiddleName: getStr("motherMiddleName"),
        motherLastName: getStr("motherLastName"),
        motherOccupation: getStr("motherOccupation"),
        motherContact: getStr("motherContact"),
        motherAddress: effectiveMotherAddress,
        motherSameAsCurrent,
        numberOfSiblings: getStr("numberOfSiblings"),
        birthOrder: getStr("birthOrder"),
        monthlyHouseholdIncome: getStr("monthlyHouseholdIncome"),
        guardianFullName: getStr("guardianFullName"),
        guardianRelationship: getStr("guardianRelationship"),
        guardianContact: getStr("guardianContact"),
        guardianAddress: effectiveGuardianAddress,
        guardianSameAsCurrent,
      };

      const elementaryBackground = {
        schoolName: getStr("elemSchoolName"),
        yearGraduated: getStr("elemYearGraduated"),
        location: getStr("elemLocation"),
        barangay: elemBarangay || getStr("elemBarangay"),
        city: elemCity || getStr("elemCity"),
        province: elemProvince || getStr("elemProvince"),
        country: elemCountry,
      };

      const shsLocationVal = getStr("shsLocation");
      const shsBarangayVal = shsBarangay || getStr("shsBarangay");
      const shsCityVal = shsCity || getStr("shsCity");
      const shsProvinceVal = shsProvince || getStr("shsProvince");
      const shsFormattedAddress = [
        shsLocationVal,
        shsBarangayVal ? `Brgy. ${shsBarangayVal}` : "",
        shsCityVal,
        shsProvinceVal,
        shsCountry,
      ]
        .filter(Boolean)
        .join(", ");

      const shsBackground = {
        shsName: getStr("shsName"),
        shsAddress: shsFormattedAddress,
        location: shsLocationVal,
        barangay: shsBarangayVal,
        city: shsCityVal,
        province: shsProvinceVal,
        country: shsCountry,
        schoolType: getStr("schoolType"),
        lrn: getStr("lrn"),
        strand: getStr("strand"),
        gwa: getStr("gwa"),
        yearGraduated: getStr("shsYearGraduated"),
        honors: getStr("honors"),
      };

      const payload = new FormData();
      payload.append("applicantId", user.id);
      payload.append("applicantEmail", user.email);
      payload.append("addressInfo", JSON.stringify(addressInfo));
      payload.append("familyInfo", JSON.stringify(familyInfo));
      payload.append(
        "elementaryBackground",
        JSON.stringify(elementaryBackground)
      );
      payload.append("shsBackground", JSON.stringify(shsBackground));
      payload.append("mockFileNames", JSON.stringify(uploadedFiles));

      const compressedEntries = await Promise.all(
        Object.entries(selectedFileObjects).map(async ([key, file]) => [
          key,
          await compressImageIfLarge(file),
        ] as const)
      );
      for (const [key, file] of compressedEntries) {
        payload.append(key, file);
      }

      const res = await fetch("/api/portal/credentials", {
        method: "POST",
        body: payload,
      });
      const json = (await res.json()) as {
        error?: string;
        documents?: Record<string, { url?: string; fileName?: string }>;
      };

      if (!res.ok) {
        setSubmitError(
          json.error || "Unable to save credentials. Please try again."
        );
        setIsSubmitting(false);
        return;
      }

      try {
        if (draftKey) {
          localStorage.removeItem(draftKey);
        }
        localStorage.setItem(`jdjs_form_completed_${user.email}`, "true");
        localStorage.setItem(
          "jdjs_submission",
          JSON.stringify({
            submittedAt: new Date().toISOString(),
            documentsCount: Object.keys(uploadedFiles).length,
            uploadedFiles,
            r2Documents: json.documents ?? {},
          })
        );
      } catch {
        // Never block navigation if localStorage quota is full
      }
      navigateTo("/dashboard", "Saving Credentials & Opening Student Portal...");
    } catch {
      setSubmitError("Network error while uploading credentials. Please try again.");
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f6f9] text-[#132337]">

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
          {isLoadingProfile || !user ? (
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 animate-pulse">
              <div className="space-y-2.5">
                <div className="h-3 w-36 rounded bg-[#d4a037]/40" />
                <div className="h-8 w-64 sm:w-80 rounded bg-white/20" />
                <div className="h-4 w-52 rounded bg-white/15" />
              </div>
              <div className="rounded-xl bg-white/10 px-5 py-3 space-y-2 w-full md:w-64">
                <div className="h-3 w-44 rounded bg-white/20" />
                <div className="h-3 w-48 rounded bg-white/15" />
                <div className="h-3 w-36 rounded bg-white/15" />
              </div>
            </div>
          ) : (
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
          )}
        </section>

        {/* Additional Address, Family, Elementary, SHS & Philippine Document Requirements Form */}
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          onInput={saveDraft}
          onChange={saveDraft}
          className="space-y-8"
        >
          {/* Applicant Address & Birth Place */}
          <section className="rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-[#132337]/10 space-y-6">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-[#132337]">
                Applicant Address &amp; Birth Place
              </h2>
              <p className="mt-1 text-xs text-[#132337]/65">
                Provide your current residential address, permanent address, and
                place of birth.
              </p>
            </div>

            {/* Current Address */}
            <div className="pt-2 border-t border-[#132337]/10 space-y-4">
              <h3 className="text-xs uppercase tracking-[0.16em] font-bold text-[#132337]/70">
                Current Address
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Country
                  </label>
                  <CountryDropdown
                    value={currentAddr.country}
                    onChange={(country) =>
                      setCurrentAddr((p) => ({
                        ...p,
                        country,
                        province: "",
                        city: "",
                        barangay: "",
                      }))
                    }
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Province
                  </label>
                  {currentAddr.country === "Philippines" ? (
                    <ProvinceDropdown
                      value={currentAddr.province}
                      onChange={(province) =>
                        setCurrentAddr((p) => ({
                          ...p,
                          province,
                          city: "",
                          barangay: "",
                        }))
                      }
                    />
                  ) : (
                    <input
                      required
                      type="text"
                      value={currentAddr.province}
                      onChange={(e) =>
                        setCurrentAddr((p) => ({
                          ...p,
                          province: e.target.value,
                        }))
                      }
                      placeholder="State / Province"
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * City / Municipality
                  </label>
                  {currentAddr.country === "Philippines" ? (
                    <CityDropdown
                      province={currentAddr.province}
                      value={currentAddr.city}
                      onChange={(city) =>
                        setCurrentAddr((p) => ({ ...p, city, barangay: "" }))
                      }
                    />
                  ) : (
                    <input
                      required
                      type="text"
                      value={currentAddr.city}
                      onChange={(e) =>
                        setCurrentAddr((p) => ({ ...p, city: e.target.value }))
                      }
                      placeholder="City / Town"
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Barangay
                  </label>
                  {currentAddr.country === "Philippines" ? (
                    <BarangayDropdown
                      province={currentAddr.province}
                      city={currentAddr.city}
                      value={currentAddr.barangay}
                      onChange={(barangay) =>
                        setCurrentAddr((p) => ({ ...p, barangay }))
                      }
                    />
                  ) : (
                    <input
                      required
                      type="text"
                      value={currentAddr.barangay}
                      onChange={(e) =>
                        setCurrentAddr((p) => ({
                          ...p,
                          barangay: e.target.value,
                        }))
                      }
                      placeholder="e.g. Brgy. San Isidro"
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Street / House No. / Subdivision
                  </label>
                  <input
                    required
                    type="text"
                    value={currentAddr.street}
                    onChange={(e) =>
                      setCurrentAddr((p) => ({ ...p, street: e.target.value }))
                    }
                    placeholder="e.g. 123 Mabini St."
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * ZIP Code
                  </label>
                  <input
                    required
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={currentAddr.zipCode}
                    onChange={(e) =>
                      setCurrentAddr((p) => ({
                        ...p,
                        zipCode: e.target.value.replace(/[^0-9]/g, ""),
                      }))
                    }
                    placeholder="e.g. 1234"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Permanent Address */}
            <div className="pt-4 border-t border-[#132337]/10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs uppercase tracking-[0.16em] font-bold text-[#132337]/70">
                  Permanent Address
                </h3>
                <button
                  type="button"
                  onClick={() => setSameAsCurrent((prev) => !prev)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    sameAsCurrent
                      ? "border-[#132337] bg-[#132337] text-white"
                      : "border-[#132337]/25 bg-[#f4f6f9] text-[#132337] hover:border-[#d4a037]"
                  }`}
                >
                  <span>{sameAsCurrent ? "✓" : "☐"}</span>
                  <span>Same as Current Address</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Country
                  </label>
                  <CountryDropdown
                    disabled={sameAsCurrent}
                    value={effectivePermAddr.country}
                    onChange={(country) =>
                      setPermAddr((p) => ({
                        ...p,
                        country,
                        province: "",
                        city: "",
                        barangay: "",
                      }))
                    }
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Province
                  </label>
                  {effectivePermAddr.country === "Philippines" ? (
                    <ProvinceDropdown
                      disabled={sameAsCurrent}
                      value={effectivePermAddr.province}
                      onChange={(province) =>
                        setPermAddr((p) => ({
                          ...p,
                          province,
                          city: "",
                          barangay: "",
                        }))
                      }
                    />
                  ) : (
                    <input
                      required
                      type="text"
                      readOnly={sameAsCurrent}
                      value={effectivePermAddr.province}
                      onChange={(e) =>
                        setPermAddr((p) => ({
                          ...p,
                          province: e.target.value,
                        }))
                      }
                      placeholder="State / Province"
                      className={`w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none ${
                        sameAsCurrent ? "bg-[#f4f6f9] text-[#132337]/75" : ""
                      }`}
                    />
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * City / Municipality
                  </label>
                  {effectivePermAddr.country === "Philippines" ? (
                    <CityDropdown
                      disabled={sameAsCurrent}
                      province={effectivePermAddr.province}
                      value={effectivePermAddr.city}
                      onChange={(city) =>
                        setPermAddr((p) => ({ ...p, city, barangay: "" }))
                      }
                    />
                  ) : (
                    <input
                      required
                      type="text"
                      readOnly={sameAsCurrent}
                      value={effectivePermAddr.city}
                      onChange={(e) =>
                        setPermAddr((p) => ({ ...p, city: e.target.value }))
                      }
                      placeholder="City / Town"
                      className={`w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none ${
                        sameAsCurrent ? "bg-[#f4f6f9] text-[#132337]/75" : ""
                      }`}
                    />
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Barangay
                  </label>
                  {effectivePermAddr.country === "Philippines" ? (
                    <BarangayDropdown
                      disabled={sameAsCurrent}
                      province={effectivePermAddr.province}
                      city={effectivePermAddr.city}
                      value={effectivePermAddr.barangay}
                      onChange={(barangay) =>
                        setPermAddr((p) => ({ ...p, barangay }))
                      }
                    />
                  ) : (
                    <input
                      required
                      type="text"
                      readOnly={sameAsCurrent}
                      value={effectivePermAddr.barangay}
                      onChange={(e) =>
                        setPermAddr((p) => ({ ...p, barangay: e.target.value }))
                      }
                      placeholder="e.g. Brgy. San Isidro"
                      className={`w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none ${
                        sameAsCurrent ? "bg-[#f4f6f9] text-[#132337]/75" : ""
                      }`}
                    />
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Street / House No. / Subdivision
                  </label>
                  <input
                    required
                    type="text"
                    readOnly={sameAsCurrent}
                    value={effectivePermAddr.street}
                    onChange={(e) =>
                      setPermAddr((p) => ({ ...p, street: e.target.value }))
                    }
                    placeholder="e.g. 123 Mabini St."
                    className={`w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none ${
                      sameAsCurrent ? "bg-[#f4f6f9] text-[#132337]/75" : ""
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * ZIP Code
                  </label>
                  <input
                    required
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    readOnly={sameAsCurrent}
                    value={effectivePermAddr.zipCode}
                    onChange={(e) =>
                      setPermAddr((p) => ({
                        ...p,
                        zipCode: e.target.value.replace(/[^0-9]/g, ""),
                      }))
                    }
                    placeholder="e.g. 1234"
                    className={`w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none ${
                      sameAsCurrent ? "bg-[#f4f6f9] text-[#132337]/75" : ""
                    }`}
                  />
                </div>
              </div>
            </div>

            {/* Birth Address */}
            <div className="pt-4 border-t border-[#132337]/10 space-y-4">
              <h3 className="text-xs uppercase tracking-[0.16em] font-bold text-[#132337]/70">
                Birth Address / Place of Birth
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Birth Country
                  </label>
                  <CountryDropdown
                    value={birthAddr.country}
                    onChange={(country) =>
                      setBirthAddr((p) => ({
                        ...p,
                        country,
                        province: "",
                        city: "",
                      }))
                    }
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Birth Province
                  </label>
                  {birthAddr.country === "Philippines" ? (
                    <ProvinceDropdown
                      value={birthAddr.province}
                      onChange={(province) =>
                        setBirthAddr((p) => ({ ...p, province, city: "" }))
                      }
                    />
                  ) : (
                    <input
                      required
                      type="text"
                      value={birthAddr.province}
                      onChange={(e) =>
                        setBirthAddr((p) => ({
                          ...p,
                          province: e.target.value,
                        }))
                      }
                      placeholder="State / Province"
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Birth City / Municipality
                  </label>
                  {birthAddr.country === "Philippines" ? (
                    <CityDropdown
                      province={birthAddr.province}
                      value={birthAddr.city}
                      onChange={(city) =>
                        setBirthAddr((p) => ({ ...p, city }))
                      }
                    />
                  ) : (
                    <input
                      required
                      type="text"
                      value={birthAddr.city}
                      onChange={(e) =>
                        setBirthAddr((p) => ({ ...p, city: e.target.value }))
                      }
                      placeholder="City / Town"
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                  )}
                </div>
              </div>
            </div>
          </section>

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
                    name="fatherFirstName"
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
                    name="fatherMiddleName"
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
                    name="fatherLastName"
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
                    name="fatherOccupation"
                    type="text"
                    placeholder="e.g. Civil Engineer"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Father&apos;s Contact No.
                  </label>
                  <PhoneNumberInput
                    name="fatherContact"
                    required
                    value={fatherContact}
                    onValueChange={setFatherContact}
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-semibold">
                      * Father&apos;s Current Address
                    </label>
                    <label className="inline-flex items-center gap-1 text-[11px] font-medium text-[#132337]/75 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={fatherSameAsCurrent}
                        onChange={(e) =>
                          setFatherSameAsCurrent(e.target.checked)
                        }
                        className="h-3.5 w-3.5 accent-[#132337] rounded"
                      />
                      Same as mine
                    </label>
                  </div>
                  <input
                    required
                    name="fatherAddress"
                    type="text"
                    readOnly={fatherSameAsCurrent}
                    value={effectiveFatherAddress}
                    onChange={(e) => setFatherAddress(e.target.value)}
                    placeholder="Street, Barangay, City, Province"
                    className={`w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none ${
                      fatherSameAsCurrent
                        ? "bg-[#f4f6f9] text-[#132337]/75"
                        : ""
                    }`}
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
                    * Mother&apos;s First Name
                  </label>
                  <input
                    required
                    name="motherFirstName"
                    type="text"
                    placeholder="e.g. Maria"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Mother&apos;s Maiden Middle Name
                  </label>
                  <input
                    name="motherMiddleName"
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
                    name="motherLastName"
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
                    name="motherOccupation"
                    type="text"
                    placeholder="e.g. Public School Teacher"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Mother&apos;s Contact No.
                  </label>
                  <PhoneNumberInput
                    name="motherContact"
                    required
                    value={motherContact}
                    onValueChange={setMotherContact}
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-semibold">
                      * Mother&apos;s Current Address
                    </label>
                    <label className="inline-flex items-center gap-1 text-[11px] font-medium text-[#132337]/75 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={motherSameAsCurrent}
                        onChange={(e) =>
                          setMotherSameAsCurrent(e.target.checked)
                        }
                        className="h-3.5 w-3.5 accent-[#132337] rounded"
                      />
                      Same as mine
                    </label>
                  </div>
                  <input
                    required
                    name="motherAddress"
                    type="text"
                    readOnly={motherSameAsCurrent}
                    value={effectiveMotherAddress}
                    onChange={(e) => setMotherAddress(e.target.value)}
                    placeholder="Street, Barangay, City, Province"
                    className={`w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none ${
                      motherSameAsCurrent
                        ? "bg-[#f4f6f9] text-[#132337]/75"
                        : ""
                    }`}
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
                    name="numberOfSiblings"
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
                    name="birthOrder"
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
                    name="monthlyHouseholdIncome"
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
                    name="guardianFullName"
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
                    name="guardianRelationship"
                    type="text"
                    placeholder="e.g. Mother / Aunt"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    * Guardian Contact No.
                  </label>
                  <PhoneNumberInput
                    name="guardianContact"
                    required
                    value={guardianContact}
                    onValueChange={setGuardianContact}
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-semibold">
                      * Guardian Current Address
                    </label>
                    <label className="inline-flex items-center gap-1 text-[11px] font-medium text-[#132337]/75 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={guardianSameAsCurrent}
                        onChange={(e) =>
                          setGuardianSameAsCurrent(e.target.checked)
                        }
                        className="h-3.5 w-3.5 accent-[#132337] rounded"
                      />
                      Same as mine
                    </label>
                  </div>
                  <input
                    required
                    name="guardianAddress"
                    type="text"
                    readOnly={guardianSameAsCurrent}
                    value={effectiveGuardianAddress}
                    onChange={(e) => setGuardianAddress(e.target.value)}
                    placeholder="Street, Barangay, City"
                    className={`w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none ${
                      guardianSameAsCurrent
                        ? "bg-[#f4f6f9] text-[#132337]/75"
                        : ""
                    }`}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Elementary School Background */}
          <section className="rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-[#132337]/10">
            <h2 className="font-serif text-2xl font-semibold text-[#132337]">
              Elementary School Background
            </h2>
            <p className="mt-1 text-xs text-[#132337]/65">
              Provide your elementary school details and graduation year.
            </p>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">
                  * Elementary School Name
                </label>
                <input
                  required
                  name="elemSchoolName"
                  type="text"
                  placeholder="e.g. San Isidro Elementary School"
                  className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  * Year Graduated
                </label>
                <input
                  required
                  name="elemYearGraduated"
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  onInput={(e) => {
                    e.currentTarget.value = e.currentTarget.value.replace(
                      /[^0-9]/g,
                      ""
                    );
                  }}
                  placeholder="e.g. 2021"
                  className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  * Country
                </label>
                <CountryDropdown
                  value={elemCountry}
                  onChange={(country) => {
                    setElemCountry(country);
                    setElemProvince("");
                    setElemCity("");
                    setElemBarangay("");
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  * Province
                </label>
                {elemCountry === "Philippines" ? (
                  <ProvinceDropdown
                    value={elemProvince}
                    onChange={(prov) => {
                      setElemProvince(prov);
                      setElemCity("");
                      setElemBarangay("");
                    }}
                  />
                ) : (
                  <input
                    required
                    name="elemProvince"
                    type="text"
                    value={elemProvince}
                    onChange={(e) => setElemProvince(e.target.value)}
                    placeholder="State / Province"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  * City / Municipality
                </label>
                {elemCountry === "Philippines" ? (
                  <CityDropdown
                    province={elemProvince}
                    value={elemCity}
                    onChange={(city) => {
                      setElemCity(city);
                      setElemBarangay("");
                    }}
                  />
                ) : (
                  <input
                    required
                    name="elemCity"
                    type="text"
                    value={elemCity}
                    onChange={(e) => setElemCity(e.target.value)}
                    placeholder="City / Town"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  * Barangay
                </label>
                {elemCountry === "Philippines" ? (
                  <BarangayDropdown
                    name="elemBarangay"
                    province={elemProvince}
                    city={elemCity}
                    value={elemBarangay}
                    onChange={setElemBarangay}
                  />
                ) : (
                  <input
                    required
                    name="elemBarangay"
                    type="text"
                    value={elemBarangay}
                    onChange={(e) => setElemBarangay(e.target.value)}
                    placeholder="e.g. Brgy. San Isidro"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                )}
              </div>
              <div className="sm:col-span-2 lg:col-span-2">
                <label className="block text-xs font-semibold mb-1">
                  * School Location / Street
                </label>
                <input
                  required
                  name="elemLocation"
                  type="text"
                  placeholder="e.g. Rizal Ave."
                  className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                />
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

            <div className="mt-6">
              <label className="block text-xs font-semibold mb-1">
                * Senior High School Name
              </label>
              <input
                required
                name="shsName"
                type="text"
                placeholder="e.g. Manila Science High School"
                className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
              />
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  * Country
                </label>
                <CountryDropdown
                  value={shsCountry}
                  onChange={(country) => {
                    setShsCountry(country);
                    setShsProvince("");
                    setShsCity("");
                    setShsBarangay("");
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  * Province
                </label>
                {shsCountry === "Philippines" ? (
                  <ProvinceDropdown
                    value={shsProvince}
                    onChange={(prov) => {
                      setShsProvince(prov);
                      setShsCity("");
                      setShsBarangay("");
                    }}
                  />
                ) : (
                  <input
                    required
                    name="shsProvince"
                    type="text"
                    value={shsProvince}
                    onChange={(e) => setShsProvince(e.target.value)}
                    placeholder="State / Province"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  * City / Municipality
                </label>
                {shsCountry === "Philippines" ? (
                  <CityDropdown
                    province={shsProvince}
                    value={shsCity}
                    onChange={(city) => {
                      setShsCity(city);
                      setShsBarangay("");
                    }}
                  />
                ) : (
                  <input
                    required
                    name="shsCity"
                    type="text"
                    value={shsCity}
                    onChange={(e) => setShsCity(e.target.value)}
                    placeholder="City / Town"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  * Barangay
                </label>
                {shsCountry === "Philippines" ? (
                  <BarangayDropdown
                    name="shsBarangay"
                    province={shsProvince}
                    city={shsCity}
                    value={shsBarangay}
                    onChange={setShsBarangay}
                  />
                ) : (
                  <input
                    required
                    name="shsBarangay"
                    type="text"
                    value={shsBarangay}
                    onChange={(e) => setShsBarangay(e.target.value)}
                    placeholder="e.g. Brgy. San Isidro"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                )}
              </div>
              <div className="sm:col-span-2 lg:col-span-2">
                <label className="block text-xs font-semibold mb-1">
                  * School Location / Street
                </label>
                <input
                  required
                  name="shsLocation"
                  type="text"
                  placeholder="e.g. Taft Ave."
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
                  name="schoolType"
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
                  name="lrn"
                  type="text"
                  inputMode="numeric"
                  minLength={12}
                  maxLength={12}
                  pattern="[0-9]{12}"
                  title="Enter the exact 12-digit DepEd LRN"
                  onInput={(e) => {
                    e.currentTarget.value = e.currentTarget.value
                      .replace(/\D/g, "")
                      .slice(0, 12);
                  }}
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
                  name="strand"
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
                  name="gwa"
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
                  name="shsYearGraduated"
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
                  name="honors"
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
                            handleFileChange(doc.key, file);
                          }
                        }}
                        className="text-xs text-[#132337]/80 file:mr-3 file:rounded-md file:border-0 file:bg-[#132337] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0c1826] cursor-pointer"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {submitError && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
                {submitError}
              </div>
            )}

            <div className="mt-6 flex justify-end">
              <button
                type="submit"
                disabled={isSubmitting || isNavigating}
                className="rounded-md bg-[#132337] hover:bg-[#0c1826] text-white font-semibold text-sm px-6 py-2.5 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isSubmitting || isNavigating
                  ? "Uploading & Saving..."
                  : "Save & Submit Credentials ›"}
              </button>
            </div>
          </section>
        </form>
      </main>
    </div>
  );
}
