import { serveEventFile } from "@/lib/serve-event-file";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  // Never cached, and rechecked every time: approval or access can change
  return serveEventFile((await params).id, "FILE", "private, no-store");
}
