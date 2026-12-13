import { NextResponse } from "next/server";
import { sendSupportTicketEmail } from "@/lib/mailer";

const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) {
      return NextResponse.json({ error: "This request is not allowed." }, { status: 403, headers });
    }

    const body = await request.json().catch(() => null);
    const draftText = typeof body?.draftText === "string" ? body.draftText.trim() : "";
    const rawMessages = Array.isArray(body?.messages) ? body.messages : [];

    if (!draftText || draftText.length > 6000) {
      return NextResponse.json({ error: "Missing drafted request ticket." }, { status: 400, headers });
    }

    const transcript = rawMessages
      .filter(
        (m: unknown): m is { role: "user" | "assistant"; text: string } =>
          !!m &&
          typeof m === "object" &&
          ("role" in m && (m.role === "user" || m.role === "assistant")) &&
          "text" in m &&
          typeof m.text === "string" &&
          !!m.text.trim()
      )
      .map((m: { role: "user" | "assistant"; text: string }) => ({
        role: m.role,
        text: m.text.slice(0, 2000),
      }));

    const result = await sendSupportTicketEmail({ draftText, transcript });
    if (!result.sent) {
      return NextResponse.json(
        { error: result.error || "Could not send your request ticket right now. Please try again later." },
        { status: 502, headers }
      );
    }

    return NextResponse.json({ sent: true }, { headers });
  } catch {
    return NextResponse.json(
      { error: "Could not send your request ticket right now." },
      { status: 500, headers }
    );
  }
}
