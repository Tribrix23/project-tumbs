export const VIN_VOICE_ID = "Xb7hH8MSUJpSbSDYk0k2";

type Dependencies = { getApiKey?: () => string | undefined; fetch?: typeof globalThis.fetch };

async function boundedBytes(body: ReadableStream<Uint8Array>, limit: number) {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) { await reader.cancel(); throw new Error("Too large"); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

export function createTourVoice(dependencies: Dependencies = {}) {
  const getApiKey = dependencies.getApiKey ?? (() => process.env.ELEVENLABS_API_KEY);
  const fetchSpeech = dependencies.fetch ?? globalThis.fetch;
  const limits = new Map<string, { count: number; active: number; reset: number }>();
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  const error = (message: string, status: number) => Response.json({ error: message }, { status, headers });
  return async (request: Request, account: string) => {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) return error("This request is not allowed.", 403);
    if (!request.headers.get("content-type")?.includes("application/json")) return error("Send a walkthrough explanation.", 415);
    if (!request.body || Number(request.headers.get("content-length")) > 8192) return error("The explanation is too large.", 400);
    let text: string;
    try {
      const body = JSON.parse(new TextDecoder().decode(await boundedBytes(request.body, 8192)));
      if (typeof body.text !== "string") throw new Error("Missing text");
      text = body.text.trim();
      if (text.length < 20 || text.length > 1200 || text.split(/\s+/).length > 110) throw new Error("Invalid text");
    } catch { return error("Send one complete walkthrough explanation of up to 110 words.", 400); }
    const key = getApiKey();
    if (!key) return error("Vin's voice is not configured. Text explanations are still available.", 503);
    const now = Date.now();
    for (const [id, limit] of limits) if (limit.reset <= now && !limit.active) limits.delete(id);
    if (!limits.has(account) && limits.size >= 2000) return error("Voice is busy. Try again shortly.", 429);
    const limit = limits.get(account) ?? { count: 0, active: 0, reset: now + 600_000 };
    if (limit.count >= 60 || limit.active >= 2) return error("Please wait before requesting more narration.", 429);
    limits.set(account, limit); limit.count++; limit.active++;
    try {
      const response = await fetchSpeech(`https://api.elevenlabs.io/v1/text-to-speech/${VIN_VOICE_ID}?output_format=mp3_44100_128`, {
        method: "POST", cache: "no-store", signal: AbortSignal.any([request.signal, AbortSignal.timeout(25_000)]),
        headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
        body: JSON.stringify({ text, model_id: "eleven_multilingual_v2" }),
      });
      if (!response.ok || !response.body || !response.headers.get("content-type")?.startsWith("audio/")) {
        await response.body?.cancel().catch(() => {});
        return error("Vin's voice is temporarily unavailable. Continue with the text explanation.", 502);
      }
      const bytes = await boundedBytes(response.body, 2_097_152);
      if (!bytes.byteLength) return error("No narration was returned.", 502);
      return new Response(bytes, { headers: { ...headers, "Content-Type": "audio/mpeg", "Content-Length": String(bytes.byteLength) } });
    } catch { return error("Vin's voice could not connect. Continue with the text explanation.", 502); }
    finally { limit.active = Math.max(0, limit.active - 1); }
  };
}
