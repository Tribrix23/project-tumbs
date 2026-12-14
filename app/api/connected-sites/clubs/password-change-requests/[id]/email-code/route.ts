import { connectedPasswordChanges } from "@/lib/connected-password-changes";
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return connectedPasswordChanges.emailCode(request, (await params).id);
}
