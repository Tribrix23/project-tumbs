import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export type FaqItem = {
  id: string;
  question: string;
  answer: string;
  sort_order: number;
};

export const DEFAULT_FAQS: FaqItem[] = [
  {
    id: "faq-1",
    question: "How do I apply for admission at JDJS University?",
    answer:
      "Create an admissions account using the Sign Up form on the JDJS Hub Admissions page, verify your email, and sign in to the Student Portal to submit your required documents and schedule your entrance examination.",
    sort_order: 1,
  },
  {
    id: "faq-2",
    question: "What documents do I need to upload in the Student Portal?",
    answer:
      "During initial verification, upload your Form 138 (Report Card), Form 137, PSA Birth Certificate, Certificate of Good Moral Character, 2x2 ID Photo, and Senior High School Diploma (if applicable) under Credentials & Docs.",
    sort_order: 2,
  },
  {
    id: "faq-3",
    question: "What happens after my documents are verified?",
    answer:
      "Once Admissions Faculty verifies your documents, you can check the Exam Calendar and take the JDJS College Admission Test (JCAT) as well as the entrance exam for your chosen degree program.",
    sort_order: 3,
  },
  {
    id: "faq-4",
    question: "What are the technical requirements for taking the online entrance exam?",
    answer:
      "You need a working camera, good lighting, a stable internet connection, and a quiet distraction-free room. Use the Camera & Lighting Check on the Online Examination tab before starting.",
    sort_order: 4,
  },
  {
    id: "faq-5",
    question: "Can I choose or change my degree program after taking the general entrance exam?",
    answer:
      "Yes. After taking the university entrance exam (JCAT), you select your preferred degree program in the Student Portal and then take that program’s course entrance examination.",
    sort_order: 5,
  },
  {
    id: "faq-6",
    question: "What degree programs are offered at JDJS University?",
    answer:
      "JDJS University offers 14 undergraduate programs across three colleges: Computing & Engineering (BSCS, BSIT, BSCpE, BSDSAI, BSCYS, BSSE, BSCE), Business & Architecture (BSBA, BSA, BSIE, BSARCH), and Health & Liberal Arts (BSN, BSP, ABCOMM).",
    sort_order: 6,
  },
  {
    id: "faq-7",
    question: "What happens if I miss my scheduled examination date?",
    answer:
      "The online examination only unlocks on official scheduled exam dates. If you miss your scheduled date or need assistance, check the Exam Calendar for upcoming dates or contact Admissions.",
    sort_order: 7,
  },
  {
    id: "faq-8",
    question: "When will I know if I am officially accepted?",
    answer:
      'After passing the entrance examination, your status will show "Wait for Announcement" while your course faculty finalizes the accepted students list. Once submitted, you will receive an official portal notification and email update.',
    sort_order: 8,
  },
  {
    id: "faq-9",
    question: "What requirements do accepted students need to submit?",
    answer:
      "Once officially accepted, open the Entrance Document tab in the Student Portal to upload your X-Ray result and Medical Certificate (Med Cert), optionally declare any scholarship, and settle your tuition fees.",
    sort_order: 9,
  },
  {
    id: "faq-10",
    question: "How do I declare a scholarship after being accepted?",
    answer:
      'In the Entrance Document tab, check "I have a scholarship (optional)", enter the name of your scholarship (such as DOST-SEI, CHED UniFAST, or Academic Merit), and optionally upload a supporting document.',
    sort_order: 10,
  },
  {
    id: "faq-11",
    question: "I forgot my password or cannot log in to my applicant account. What should I do?",
    answer:
      "Go to the Student Login page at /login and use the Forgot Password option to reset your password using your registered email address.",
    sort_order: 11,
  },
  {
    id: "faq-12",
    question: "Who can I ask if I have questions during my application?",
    answer:
      "You can chat with Vin, the JDJS University admissions assistant at the bottom-right corner of the page, for quick guidance on application steps, registration, and portal navigation.",
    sort_order: 12,
  },
];

const headers = { "Cache-Control": "no-store" };

export async function loadActiveFaqs(): Promise<FaqItem[]> {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("faqs")
      .select("id,question,answer,sort_order")
      .eq("is_active", true)
      .order("sort_order", { ascending: true });

    if (error || !data?.length) return DEFAULT_FAQS;
    return data as FaqItem[];
  } catch {
    return DEFAULT_FAQS;
  }
}

export async function GET() {
  const faqs = await loadActiveFaqs();
  return NextResponse.json({ faqs }, { headers });
}
