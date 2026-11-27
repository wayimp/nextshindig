"use client";

import { useState } from "react";
import { ACCEPT_ATTRIBUTE, ACCEPTED_TYPES, FILE_HELP, MAX_FILE_BYTES, MAX_FILE_MB } from "@/lib/attachment-rules";

export type CurrentAttachment = { filename: string; status: string; reviewNote: string | null };

const STATUS: Record<string, string> = {
  PENDING: "Waiting for approval",
  APPROVED: "Approved",
  REJECTED: "Not approved",
};

/** The optional photo-or-document upload. Checking size and type here avoids losing the whole form to a rejected upload. */
export default function AttachmentField({ current, eventId, needsReview }: { current?: CurrentAttachment | null; eventId?: string; needsReview: boolean }) {
  const [problem, setProblem] = useState("");
  const [remove, setRemove] = useState(false);

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">
        Photo or document <span className="font-normal text-slate-500">(optional)</span>
      </legend>
      {current && (
        <div className="rounded border bg-slate-50 p-3 text-sm">
          {current.status === "REJECTED" ? (
            <span>{current.filename}</span>
          ) : (
            <a href={`/events/${eventId}/attachment`} target="_blank" className="text-cyan-700 underline">
              {current.filename}
            </a>
          )}
          <span className="ml-2 text-slate-600">· {STATUS[current.status]}</span>
          {current.status === "REJECTED" && current.reviewNote && <p className="mt-1 text-red-700">Reviewer note: {current.reviewNote}</p>}
          <label className="mt-2 flex items-center gap-2">
            <input type="checkbox" name="removeAttachment" checked={remove} onChange={(e) => setRemove(e.target.checked)} />
            Remove this file
          </label>
        </div>
      )}
      <input
        type="file"
        name="attachment"
        accept={ACCEPT_ATTRIBUTE}
        aria-label={current ? "Replace the file" : "Upload a photo or document"}
        onChange={(e) => {
          const file = e.target.files?.[0];
          const message = !file
            ? ""
            : !ACCEPTED_TYPES.includes(file.type)
              ? "Please choose a JPG, PNG, WebP or PDF file."
              : file.size > MAX_FILE_BYTES
                ? `That file is larger than ${MAX_FILE_MB} MB.`
                : "";
          e.target.setCustomValidity(message);
          setProblem(message);
        }}
        className="block w-full rounded border p-2 text-sm"
      />
      {problem && <p className="text-xs text-red-600">{problem}</p>}
      <p className="text-xs text-slate-500">
        Handy if your event has no website: a flyer, a photo of the venue or a schedule. {FILE_HELP}
        {current ? " Choosing a new file replaces the current one." : ""}
        {needsReview ? " An administrator must approve it before other members can see it." : ""} Only upload pictures you have
        permission to share, and leave out private details such as phone numbers or home addresses you wouldn&apos;t want members to see.
      </p>
    </fieldset>
  );
}
