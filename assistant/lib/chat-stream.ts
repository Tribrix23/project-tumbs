import { isSuperAdminModule, type SuperAdminModule } from "./super-admin-navigation";

export type ChatEvent =
  | { type: "token"; text: string }
  | { type: "context"; module: SuperAdminModule; status: "available" | "unavailable" | "unsupported"; fetchedAt: string; sourceMode: "live" | "warehouse-snapshot" | "configuration" }
  | { type: "done"; truncated?: boolean; actions?: string[]; navigation?: SuperAdminModule }
  | { type: "error"; message: string };

export class ChatStreamError extends Error {
  constructor(public readonly code: "provider" | "interrupted" | "malformed") {
    super(code);
  }
}

export async function* readOpenAIStream(body: ReadableStream<Uint8Array>): AsyncGenerator<ChatEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "", truncated = false;
  function event(frame: string): ChatEvent[] {
    const data = frame.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart()).join("\n").trim();
    if (!data) return [];
    if (data === "[DONE]") return [{ type: "done", truncated }];
    let parsed;
    try { parsed = JSON.parse(data); } catch { throw new ChatStreamError("malformed"); }
    if (!parsed || typeof parsed !== "object") throw new ChatStreamError("malformed");
    if (parsed.error) throw new ChatStreamError("provider");
    const choice = parsed.choices?.[0];
    if (choice?.finish_reason === "length") truncated = true;
    const content = choice?.delta?.content;
    return typeof content === "string" && content ? [{ type: "token", text: content }] : [];
  }
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      if (buffer.length > 262144) throw new ChatStreamError("malformed");
      let boundary: RegExpExecArray | null;
      while ((boundary = /\r?\n\r?\n/.exec(buffer))) {
        const frame = buffer.slice(0, boundary.index);
        buffer = buffer.slice(boundary.index + boundary[0].length);
        for (const item of event(frame)) { yield item; if (item.type === "done") return; }
      }
      if (done) {
        if (buffer.trim()) for (const item of event(buffer)) { yield item; if (item.type === "done") return; }
        throw new ChatStreamError("interrupted");
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export async function* readChatEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<ChatEvent> {
  const reader = body.getReader(), decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      if (buffer.length > 262144) throw new ChatStreamError("malformed");
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      if (done && buffer.trim()) { lines.push(buffer); buffer = ""; }
      for (const line of lines) {
        if (!line.trim()) continue;
        let item: ChatEvent;
        try { item = JSON.parse(line); } catch { throw new ChatStreamError("malformed"); }
        if (!item || typeof item !== "object") throw new ChatStreamError("malformed");
        if (item.type === "token" && typeof item.text === "string") yield item;
        else if (item.type === "context" && isSuperAdminModule(item.module) && ["available", "unavailable", "unsupported"].includes(item.status)
          && typeof item.fetchedAt === "string" && Number.isFinite(Date.parse(item.fetchedAt)) && ["live", "warehouse-snapshot", "configuration"].includes(item.sourceMode)) yield item;
        else if (item.type === "error" && typeof item.message === "string") { yield item; return; }
        else if (item.type === "done") {
          yield { ...item, navigation: !item.truncated && isSuperAdminModule(item.navigation) ? item.navigation : undefined };
          return;
        }
        else throw new ChatStreamError("malformed");
      }
      if (done) throw new ChatStreamError("interrupted");
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
