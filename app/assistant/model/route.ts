import { readFile } from "node:fs/promises";
import path from "node:path";

export async function GET() {
  const model = await readFile(path.join(process.cwd(), "assistant", "flame-assistant.glb"));
  return new Response(new Uint8Array(model), {
    headers: {
      "Content-Type": "model/gltf-binary",
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
