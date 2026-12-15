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
  const limits = new Map<string, { count: number; requests: number; active: number; reset: number }>();
  const clips = new Map<string, { bytes: Uint8Array; expires: number }>();
  let cachedBytes = 0;
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  const error = (message: string, status: number, code = "voice_unavailable") => Response.json({ error: message, code }, { status, headers });
  const audio = (bytes: Uint8Array) => new Response(new Uint8Array(bytes), { headers: { ...headers, "Content-Type": "audio/mpeg", "Content-Length": String(bytes.byteLength) } });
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
    if (!key) return error("Vin's voice is not configured. Set the server's ElevenLabs key, then retry. The explanation will stay here.", 503, "voice_not_configured");
    const now = Date.now();
    for (const [id, clip] of clips) if (clip.expires <= now) { cachedBytes -= clip.bytes.byteLength; clips.delete(id); }
    for (const [id, limit] of limits) if (limit.reset <= now && !limit.active) limits.delete(id);
    if (!limits.has(account) && limits.size >= 2000) return error("Voice is busy. Try again shortly.", 429);
    const limit = limits.get(account) ?? { count: 0, requests: 0, active: 0, reset: now + 600_000 };
    limits.set(account, limit);
    if (limit.requests >= 240) return error("Please wait before requesting more narration playback.", 429, "voice_rate_limited");
    limit.requests++;
    const clipKey = JSON.stringify([account, text]);
    const cached = clips.get(clipKey);
    if (cached) return audio(cached.bytes);
    if (limit.count >= 60 || limit.active >= 2) return error("Vin has reached its temporary narration limit. Wait a few minutes, then retry voice. The explanation will stay here.", 429, "voice_rate_limited");
    limits.set(account, limit); limit.count++; limit.active++;
    try {
      const response = await fetchSpeech(`https://api.elevenlabs.io/v1/text-to-speech/${VIN_VOICE_ID}?output_format=mp3_44100_128`, {
        method: "POST", cache: "no-store", signal: AbortSignal.any([request.signal, AbortSignal.timeout(25_000)]),
        headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
        body: JSON.stringify({ text, model_id: "eleven_multilingual_v2" }),
      });
      if (!response.ok) {
        let status = "";
        try {
          const detail = response.body ? JSON.parse(new TextDecoder().decode(await boundedBytes(response.body, 8192)))?.detail : null;
          status = typeof detail?.status === "string" ? detail.status : typeof detail?.code === "string" ? detail.code : "";
        } catch { /* Provider text and private details are never returned. */ }
        if (status === "quota_exceeded") return error("The configured ElevenLabs account has insufficient voice credits. Restore its quota, then retry voice.", 502, "voice_quota_exceeded");
        if (["invalid_api_key", "missing_api_key", "unauthorized"].includes(status) || response.status === 401) return error("ElevenLabs rejected the configured API key. Check its validity and text-to-speech permissions, then retry.", 502, "voice_auth_error");
        if (["voice_not_found", "voice_access_denied", "subscription_required", "insufficient_permissions", "feature_not_available"].includes(status) || response.status === 403 || response.status === 404) return error("The configured ElevenLabs account cannot access Vin's selected voice. Check that voice and the account permissions, then retry.", 502, "voice_access_error");
        if (response.status === 429) return error("ElevenLabs is limiting narration requests. Wait briefly, then retry voice.", 502, "voice_provider_busy");
        return error("ElevenLabs could not generate narration. Retry voice or read the explanation here.", 502);
      }
      if (!response.body || !response.headers.get("content-type")?.startsWith("audio/")) {
        await response.body?.cancel().catch(() => {});
        return error("Vin's voice is temporarily unavailable. Continue with the text explanation.", 502);
      }
      const bytes = await boundedBytes(response.body, 2_097_152);
      if (!bytes.byteLength) return error("No narration was returned.", 502);
      while (clips.size >= 80 || cachedBytes + bytes.byteLength > 16_777_216) {
        const oldest = clips.keys().next().value;
        if (!oldest) break;
        cachedBytes -= clips.get(oldest)!.bytes.byteLength; clips.delete(oldest);
      }
      clips.set(clipKey, { bytes, expires: now + 600_000 }); cachedBytes += bytes.byteLength;
      return audio(bytes);
    } catch { return error("Vin's voice could not connect. Continue with the text explanation.", 502); }
    finally { limit.active = Math.max(0, limit.active - 1); }
  };
}
