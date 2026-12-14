import { NextResponse } from "next/server";
import { createChatHandler } from "@/assistant/server/chat-handler";
import { getFacultySession, isSuperAdministrator } from "@/lib/faculty-session";
import { loadAdminDataContext } from "@/assistant/server/admin-data";

export const maxDuration = 60;
const chat = createChatHandler({ audience: "super-admin", loadContext: loadAdminDataContext });

export async function POST(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const session = await getFacultySession();
    if (!session) return NextResponse.json({ error: "Sign in again to chat with Vin." }, { status: 401, headers });
    if (!isSuperAdministrator(session.role) || session.must_change_password) {
      return NextResponse.json({ error: "Vin's Super Admin guide requires an active Super Administrator account." }, { status: 403, headers });
    }
    return await chat(request);
  } catch {
    return NextResponse.json({ error: "Vin could not connect. Please try again shortly." }, { status: 503, headers });
  }
}
