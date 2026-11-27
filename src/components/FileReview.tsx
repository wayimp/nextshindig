import { isImage } from "@/lib/attachment-rules";
import { approveFile, rejectFile } from "@/app/(app)/admin/files/actions";
import ConfirmButton from "@/components/ConfirmButton";

type Props = { eventId: string; file: { id: string; filename: string; mime: string; size: number; status: string; kind: string } };

/** Preview an uploaded file with the administrator's decision buttons. */
export default function FileReview({ eventId, file }: Props) {
  const isThumbnail = file.kind === "THUMBNAIL";
  const href = `/events/${eventId}/${isThumbnail ? "thumbnail" : "attachment"}`;
  return (
    <div className="space-y-2 rounded border p-3">
      <p className="text-sm">
        <span className="font-medium">{isThumbnail ? "Thumbnail picture" : file.filename}</span>
        <span className="text-slate-500"> · {Math.max(1, Math.round(file.size / 1024))} KB · </span>
        {file.status === "PENDING" ? <span className="text-amber-700">file needs approval</span> : <span className="text-green-700">file approved</span>}
      </p>
      {isImage(file.mime) ? (
        // A plain img: the picture is private and served through our access check, so the image optimizer can't fetch it
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`${href}?v=${file.id}`} alt={`Uploaded file ${file.filename}`} className="max-h-80 rounded border" />
      ) : (
        <p className="text-sm">
          <a href={href} className="text-cyan-700 underline">
            Download the PDF to check it
          </a>
          <span className="block text-xs text-slate-500">PDFs aren&apos;t virus-scanned. Open them with an up-to-date viewer.</span>
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {file.status === "PENDING" && (
          <form action={approveFile.bind(null, file.id, eventId)}>
            <button className="rounded bg-green-700 px-3 py-1.5 text-sm text-white hover:bg-green-800">Approve file</button>
          </form>
        )}
        <form action={rejectFile.bind(null, file.id, eventId)} className="flex flex-1 items-center gap-2">
          <input name="note" maxLength={300} placeholder="Reason (shown to the organizer)" className="min-w-40 flex-1 rounded border p-1.5 text-sm" />
          <ConfirmButton
            message={`${file.status === "PENDING" ? "Reject" : "Take down"} this file? Its contents will be deleted.`}
            className="rounded border border-red-600 px-3 py-1.5 text-sm text-red-700 hover:bg-red-50"
          >
            {file.status === "PENDING" ? "Reject file" : "Take down"}
          </ConfirmButton>
        </form>
      </div>
    </div>
  );
}
