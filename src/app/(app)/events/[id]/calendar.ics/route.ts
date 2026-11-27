import { db } from "@/lib/db";
import { canViewEvent, requireUser } from "@/lib/authz";
import { buildIcs } from "@/lib/ics";
import { safeHttpUrl } from "@/lib/url";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const ev = await db.event.findUnique({ where: { id }, include: { owner: { select: { status: true } } } });
  if (!ev || !canViewEvent(ev, user)) return new Response("Not found", { status: 404 });

  const body = buildIcs(
    {
      id: ev.id,
      title: ev.title,
      description: ev.description,
      start: ev.start,
      end: ev.end,
      location: [ev.venue, ev.address, ev.city, ev.state].filter(Boolean).join(", ") || null,
      url: safeHttpUrl(ev.url),
    },
    new URL(req.url).hostname,
  );
  const filename = ev.title.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "event";

  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
