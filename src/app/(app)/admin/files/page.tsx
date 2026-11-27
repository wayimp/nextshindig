import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";
import FileReview from "@/components/FileReview";

export default async function FilesPage() {
  await requireAdmin();
  // File contents are deliberately not selected here
  const files = await db.attachment.findMany({
    where: { status: "PENDING" },
    orderBy: { createdAt: "asc" },
    take: 50,
    select: {
      id: true,
      filename: true,
      mime: true,
      kind: true,
      size: true,
      status: true,
      event: { select: { id: true, title: true, status: true, owner: { select: { alias: true, email: true } } } },
    },
  });

  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-xl font-semibold">Uploaded files</h1>
      <p className="rounded-xl bg-cyan-50 p-4 text-sm text-cyan-900">
        Approve only files that are about the event and suitable for every member, including sheltered families. Check for modest,
        appropriate pictures, and for people (especially children) or private details that shouldn&apos;t be shared. Files are
        approved separately from the event, and stay hidden from other members until you approve them.
      </p>
      {files.length === 0 && <div className="rounded-xl bg-white p-6 text-sm text-slate-500 shadow">No files waiting.</div>}
      {files.map((f) => (
        <article key={f.id} className="space-y-2 rounded-xl bg-white p-4 shadow">
          <h2 className="font-semibold">
            <Link href={`/events/${f.event.id}`} className="hover:underline">
              {f.event.title}
            </Link>
          </h2>
          <p className="text-xs text-slate-500">
            Uploaded by {f.event.owner.alias ?? f.event.owner.email} · event is {f.event.status.toLowerCase()}
          </p>
          <FileReview eventId={f.event.id} file={f} />
        </article>
      ))}
    </div>
  );
}
