import { serveEventFile } from "@/lib/serve-event-file";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  // Thumbnails appear many at a time in search results, so the member's own browser may keep one for five minutes.
  // The address includes the upload's id, so a replacement shows at once.
  return serveEventFile((await params).id, "THUMBNAIL", "private, max-age=300");
}
