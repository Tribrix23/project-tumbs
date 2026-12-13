import { readFile } from "node:fs/promises";
import path from "node:path";

const clips: Record<string, string> = {
  vin: "vin.mp3",
  "need-a-hand": "need-a-hand.mp3",
  "having-problems": "having-problems.mp3",
};

export async function GET(request: Request) {
  const clip = new URL(request.url).searchParams.get("clip") ?? "";
  if (!Object.hasOwn(clips, clip)) return new Response("Voice clip not found", { status: 404 });
  const data = await readFile(path.join(process.cwd(), "assistant", "voices", clips[clip]));
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "audio/mpeg",
      "Content-Length": String(data.byteLength),
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
