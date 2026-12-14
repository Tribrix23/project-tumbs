import { getFacultySession, isSuperAdministrator } from "@/lib/faculty-session";
import { createTourVoice } from "@/assistant/server/tour-voice";

export const maxDuration = 30;
const speak = createTourVoice();

export async function POST(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const session = await getFacultySession();
    if (!session) return Response.json({ error: "Sign in again to hear Vin." }, { status: 401, headers });
    if (!isSuperAdministrator(session.role) || session.must_change_password) {
      return Response.json({ error: "Narration requires an active Super Administrator account." }, { status: 403, headers });
    }
    return await speak(request, session.id);
  } catch { return Response.json({ error: "Vin's voice is unavailable." }, { status: 503, headers }); }
}
