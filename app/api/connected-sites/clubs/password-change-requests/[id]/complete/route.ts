import { connectedPasswordChanges } from "@/lib/connected-password-changes";
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return connectedPasswordChanges.complete(request, (await params).id);
}
