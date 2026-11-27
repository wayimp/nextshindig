"use client";

import { useRef, useState } from "react";
import { MAX_THUMB_BYTES, MAX_THUMB_SOURCE_MB, STOCK_IMAGES, stockSrc, THUMB_HEIGHT, THUMB_WIDTH } from "@/lib/event-images";

export type CurrentThumbnail = { id: string; status: string; reviewNote: string | null };

type Props = { stock?: string | null; current?: CurrentThumbnail | null; eventId?: string; needsReview: boolean };

/** Crop the middle of a picture to the thumbnail shape and shrink it. */
async function shrink(file: File): Promise<File> {
  const picture = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = THUMB_WIDTH;
  canvas.height = THUMB_HEIGHT;
  const scale = Math.max(THUMB_WIDTH / picture.width, THUMB_HEIGHT / picture.height);
  const [w, h] = [picture.width * scale, picture.height * scale];
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff"; // behind any transparent areas
  context.fillRect(0, 0, THUMB_WIDTH, THUMB_HEIGHT);
  context.drawImage(picture, (THUMB_WIDTH - w) / 2, (THUMB_HEIGHT - h) / 2, w, h);
  for (const quality of [0.82, 0.65, 0.5]) {
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
    if (blob && blob.size <= MAX_THUMB_BYTES) return new File([blob], "thumbnail.jpg", { type: "image/jpeg" });
  }
  throw new Error("still too large");
}

const tile = "block aspect-video w-full rounded border-2 border-transparent object-cover peer-checked:border-cyan-700 peer-checked:ring-2 peer-checked:ring-cyan-700 peer-focus-visible:ring-4";

/** Choose the event's small picture: automatic, a stock illustration, or the organizer's own. */
export default function ImagePicker({ stock, current, eventId, needsReview }: Props) {
  const keepable = current && current.status !== "REJECTED" ? current : null;
  const [choice, setChoice] = useState<string>(keepable ? "keep" : (stock ?? "auto"));
  const [preview, setPreview] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const clearUpload = () => {
    if (input.current) {
      input.current.value = "";
      input.current.setCustomValidity("");
    }
    setPreview(null);
    setProblem("");
  };
  const pick = (value: string) => {
    clearUpload();
    setChoice(value);
  };

  const choose = async (file: File | undefined) => {
    if (!file) return;
    const box = input.current!;
    const fail = (message: string) => {
      box.value = "";
      setPreview(null);
      setProblem(message);
    };
    if (file.size > MAX_THUMB_SOURCE_MB * 1024 * 1024) return fail(`Please choose a picture under ${MAX_THUMB_SOURCE_MB} MB.`);
    // Hold the form until the smaller copy is ready
    box.setCustomValidity("Still preparing your picture…");
    try {
      const small = await shrink(file);
      const swap = new DataTransfer();
      swap.items.add(small);
      box.files = swap.files; // send the small copy instead of the original
      box.setCustomValidity("");
      const reader = new FileReader();
      reader.onload = () => setPreview(String(reader.result));
      reader.readAsDataURL(small);
      setProblem("");
      setChoice("upload");
    } catch {
      box.setCustomValidity("");
      fail("That picture couldn't be read. Please use a JPG, PNG or WebP.");
    }
  };

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">
        Thumbnail picture <span className="font-normal text-slate-500">(optional)</span>
      </legend>
      {current?.status === "REJECTED" && (
        <p className="rounded bg-red-50 p-2 text-sm text-red-800">
          Your own picture wasn&apos;t approved.{current.reviewNote ? ` Reviewer note: ${current.reviewNote}` : ""}
        </p>
      )}

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {keepable && (
          <label className="cursor-pointer text-center text-xs">
            <input type="radio" name="imageChoice" value="keep" checked={choice === "keep"} onChange={() => pick("keep")} className="peer sr-only" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/events/${eventId}/thumbnail?v=${keepable.id}`} alt="Your current picture" className={tile} />
            Your picture{keepable.status === "PENDING" ? " (awaiting approval)" : ""}
          </label>
        )}
        <label className="cursor-pointer text-center text-xs">
          <input type="radio" name="imageChoice" value="auto" checked={choice === "auto"} onChange={() => pick("auto")} className="peer sr-only" />
          <span className={`${tile} grid place-items-center bg-slate-100 p-1 text-sm text-slate-700`}>Automatic</span>
          Matches the event type
        </label>
        {STOCK_IMAGES.map(([key, description]) => (
          <label key={key} className="cursor-pointer" title={description}>
            <input type="radio" name="imageChoice" value={key} checked={choice === key} onChange={() => pick(key)} className="peer sr-only" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={stockSrc(key)} alt={description} className={tile} />
          </label>
        ))}
        {preview && (
          <label className="cursor-pointer text-center text-xs">
            <input type="radio" name="imageChoice" value="upload" checked={choice === "upload"} onChange={() => setChoice("upload")} className="peer sr-only" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="Preview of your new picture" className={tile} />
            Your new picture
          </label>
        )}
      </div>

      <label className="block text-sm">
        Or upload your own picture
        <input
          ref={input}
          type="file"
          name="thumbnail"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => choose(e.target.files?.[0])}
          className="mt-1 block w-full rounded border p-2 text-sm"
        />
      </label>
      {problem && <p className="text-xs text-red-600">{problem}</p>}
      <p className="text-xs text-slate-500">
        Your picture is cropped from the middle to a wide shape, so check the preview.
        {needsReview
          ? " An administrator must approve it; until then other members see the automatic picture."
          : ""}{" "}
        Only upload pictures you have permission to share.
      </p>
    </fieldset>
  );
}
