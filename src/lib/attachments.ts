import sharp from "sharp";
import { MAX_FILE_BYTES } from "@/lib/attachment-rules";
import { MAX_THUMB_BYTES, THUMB_HEIGHT, THUMB_WIDTH } from "@/lib/event-images";

const MAX_EDGE = 2000;

export type CleanFile = { filename: string; mime: string; size: number; data: Uint8Array<ArrayBuffer> };

/** A safe display name: no paths or control characters, with the extension matching what the file really is. */
function safeName(original: string, extension: string) {
  const stem = original
    .split(/[\\/]/)
    .pop()!
    .replace(/\.[^.]*$/, "")
    .replace(/[^\p{L}\p{N} ()_-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  return `${stem || "attachment"}.${extension}`;
}

/** What the bytes actually are. The browser's claimed type and the file name are never trusted. */
function sniff(b: Buffer): "jpeg" | "png" | "webp" | "pdf" | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "webp";
  if (b.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  return null;
}

/**
 * Check an upload and make it safe to keep. Photos are decoded and re-saved, which drops hidden metadata
 * (such as the GPS position phones embed) and anything that isn't picture data, and shrinks very large ones.
 * PDFs can't be cleaned this way, so they're kept as they are and only ever offered as a download.
 * Returns null if the file isn't acceptable.
 */
export async function cleanUpload(file: File): Promise<CleanFile | null> {
  if (file.size === 0 || file.size > MAX_FILE_BYTES) return null;
  const input = Buffer.from(await file.arrayBuffer());
  const kind = sniff(input);
  if (!kind) return null;

  if (kind === "pdf") {
    return { filename: safeName(file.name, "pdf"), mime: "application/pdf", size: input.length, data: new Uint8Array(input) };
  }
  try {
    // rotate() applies the camera's orientation before the metadata is discarded
    const base = sharp(input, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true });
    const output =
      kind === "png"
        ? await base.png().toBuffer()
        : kind === "webp"
          ? await base.webp({ quality: 82 }).toBuffer()
          : await base.jpeg({ quality: 82 }).toBuffer();
    if (output.length > MAX_FILE_BYTES) return null;
    return {
      filename: safeName(file.name, kind === "jpeg" ? "jpg" : kind),
      mime: `image/${kind}`,
      size: output.length,
      data: new Uint8Array(output),
    };
  } catch {
    return null; // damaged, or not really an image
  }
}

/**
 * Check an uploaded thumbnail and re-save it at the standard size. The browser has already shrunk it; this doesn't rely
 * on that, and like other photos it's decoded and re-saved, so hidden metadata and non-picture data are dropped.
 */
export async function cleanThumbnail(file: File): Promise<CleanFile | null> {
  if (file.size === 0 || file.size > MAX_THUMB_BYTES) return null;
  const input = Buffer.from(await file.arrayBuffer());
  const kind = sniff(input);
  if (!kind || kind === "pdf") return null;
  try {
    const output = await sharp(input, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize({ width: THUMB_WIDTH, height: THUMB_HEIGHT, fit: "cover" })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 82 })
      .toBuffer();
    return { filename: "thumbnail.jpg", mime: "image/jpeg", size: output.length, data: new Uint8Array(output) };
  } catch {
    return null;
  }
}
