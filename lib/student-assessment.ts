export type AssessmentSubject = {
  id: string; code: string; title: string; instructor: string; units: string; hours: string;
  days: string; start: string; end: string;
};
export type AssessmentFee = { id: string; label: string; amount: string };
export type AssessmentPayment = { id: string; receipt: string; date: string; amount: string };
export type AssessmentForm = {
  studentNumber: string; major: string; documentCode: string; revisionNo: string; effectiveDate: string;
  scholarship: string; tuitionPerUnit: string; discount: string; nstpReduction: string;
  fees: AssessmentFee[]; installments: AssessmentFee[]; payments: AssessmentPayment[];
  subjects: AssessmentSubject[]; assessedBy: string; assessorTitle: string; registrar: string;
  midtermDate: string; finalDate: string; notes: string;
};
export type AssessmentStudent = { id: string; name: string; address: string; course: string; section: string; yearLevel: number };
export type AssessmentData = {
  student: AssessmentStudent; period: { id: string; academic_year: string; term: string; status: string };
  form: AssessmentForm | null; revision: number; updatedAt: string | null; setupRequired?: boolean;
};
export const ASSESSMENT_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export function createAssessment(): AssessmentForm {
  return {
    studentNumber: "", major: "", documentCode: "", revisionNo: "0", effectiveDate: "", scholarship: "",
    tuitionPerUnit: "", discount: "", nstpReduction: "", subjects: [], payments: [],
    fees: ["ACAD Fee", "Athletic Fee", "Computer Fee", "Cultural Fee", "Dental Fee", "Guidance Fee", "ICT Development Fee", "ID Sticker", "Infrastructure Development Fee", "Internet Fee", "Library Fee", "Medical Fee", "Penalty", "PTA", "Registration Fee", "School Publication", "SCUAA Fee", "SSG"].map((label, i) => ({ id: `fee-${i}`, label, amount: "" })),
    installments: ["Payable upon enrollment", "Long test", "Midterm", "Endterm"].map((label, i) => ({ id: `installment-${i}`, label, amount: "" })),
    assessedBy: "", assessorTitle: "", registrar: "", midtermDate: "", finalDate: "", notes: "",
  };
}
// Monetary inputs are converted to integer centavos before arithmetic.
export function toCents(value: string): number {
  if (value === "") return 0;
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(value)) throw new Error("Enter a positive amount with at most two decimal places.");
  const [whole, fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
export function assessmentTotals(form: AssessmentForm) {
  const unitHundredths = form.subjects.reduce((sum, subject) => sum + toCents(subject.units), 0);
  const hours = form.subjects.reduce((sum, subject) => sum + toCents(subject.hours), 0) / 100;
  const tuition = Math.round(toCents(form.tuitionPerUnit) * unitHundredths / 100);
  const discount = toCents(form.discount), reduction = toCents(form.nstpReduction);
  const miscellaneous = form.fees.reduce((sum, fee) => sum + toCents(fee.amount), 0);
  const total = tuition - discount - reduction + miscellaneous;
  const paid = form.payments.reduce((sum, payment) => sum + toCents(payment.amount), 0);
  const scheduled = form.installments.reduce((sum, fee) => sum + toCents(fee.amount), 0);
  return { units: unitHundredths / 100, hours, tuition, netTuition: tuition - discount - reduction, miscellaneous, total, paid, balance: total - paid, scheduled };
}
export function money(cents: number): string {
  return (cents / 100).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
export function subjectDays(value: string): string[] {
  return value.split(",").map(day => day.trim()).filter(Boolean);
}
export function validateAssessment(value: unknown): string | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "Send a valid assessment form.";
  const f = value as AssessmentForm;
  for (const key of ["studentNumber", "major", "documentCode", "revisionNo", "effectiveDate", "scholarship", "assessedBy", "assessorTitle", "registrar", "midtermDate", "finalDate", "notes"] as const) {
    if (typeof f[key] !== "string" || f[key].length > (key === "notes" ? 2000 : 250)) return "Check the student and document details.";
  }
  for (const key of ["effectiveDate", "midtermDate", "finalDate"] as const) {
    if (f[key] && (!/^\d{4}-\d{2}-\d{2}$/.test(f[key]) || Number.isNaN(Date.parse(f[key])) || new Date(f[key]).toISOString().slice(0, 10) !== f[key])) return "Enter valid document and examination dates.";
  }
  if (!Array.isArray(f.subjects) || f.subjects.length > 40 || !Array.isArray(f.fees) || f.fees.length > 50 || !Array.isArray(f.installments) || f.installments.length > 12 || !Array.isArray(f.payments) || f.payments.length > 100) return "An assessment supports up to 40 subjects, 50 fees, 12 installments and 100 payments.";
  try {
    for (const amount of [f.tuitionPerUnit, f.discount, f.nstpReduction]) { if (typeof amount !== "string") return "Check the tuition amounts."; toCents(amount); }
    for (const list of [f.fees, f.installments]) {
      const ids = new Set<string>();
      for (const fee of list) {
        if (!fee || typeof fee.id !== "string" || !fee.id || fee.id.length > 100 || ids.has(fee.id) || typeof fee.label !== "string" || !fee.label.trim() || fee.label.length > 150 || typeof fee.amount !== "string") return "Give each fee or installment a distinct ID and a label.";
        ids.add(fee.id); toCents(fee.amount);
      }
    }
    const paymentIds = new Set<string>();
    for (const p of f.payments) {
      if (!p || typeof p.id !== "string" || !p.id || p.id.length > 100 || paymentIds.has(p.id) || typeof p.receipt !== "string" || p.receipt.length > 100 || typeof p.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(p.date) || Number.isNaN(Date.parse(p.date)) || new Date(p.date).toISOString().slice(0, 10) !== p.date || typeof p.amount !== "string") return "Each payment needs a unique ID and a valid date.";
      paymentIds.add(p.id); toCents(p.amount);
    }
    const ids = new Set<string>();
    for (const s of f.subjects) {
      if (!s || typeof s.id !== "string" || !s.id || s.id.length > 100 || ids.has(s.id)) return "Each subject needs a unique ID.";
      ids.add(s.id);
      for (const key of ["code", "title", "instructor", "days", "start", "end", "units", "hours"] as const) if (typeof s[key] !== "string" || s[key].length > 250) return "Check the subject details.";
      if (!s.code.trim() || !s.title.trim()) return "Enter a code and title for every subject.";
      if (toCents(s.units) > 10000 || toCents(s.hours) > 16800) return "Check each subject’s units and weekly hours.";
      if (s.days || s.start || s.end) {
        const days = subjectDays(s.days);
        if (!days.length || new Set(days).size !== days.length || days.some(day => !ASSESSMENT_DAYS.includes(day)) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(s.start) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(s.end) || s.start >= s.end) return "Schedules need comma-separated days (Mon, Wed), a start time, and a later end time.";
      }
    }
    for (let i = 0; i < f.subjects.length; i++) for (let j = i + 1; j < f.subjects.length; j++) {
      const a = f.subjects[i], b = f.subjects[j];
      if (a.start && b.start && subjectDays(a.days).some(day => subjectDays(b.days).includes(day)) && a.start < b.end && b.start < a.end) return `${a.code} and ${b.code} have overlapping schedules.`;
    }
    const totals = assessmentTotals(f);
    if (totals.netTuition < 0) return "Discounts and NSTP reductions cannot exceed tuition.";
    if (totals.scheduled && totals.scheduled !== totals.total) return "The payment schedule must add up to the total assessment.";
  } catch (error) { return error instanceof Error ? error.message : "Check the assessment amounts."; }
  return null;
}
