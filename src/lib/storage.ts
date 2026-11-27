import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, get, put } from "@vercel/blob";

/**
 * Where uploaded files live. With a Vercel Blob store connected, they go to that store as PRIVATE blobs: they can't be
 * opened by address, only read by this server, which checks who is asking. Without one (local development) they go in
 * the ./.uploads folder.
 */

/** Only names we generate ourselves are ever accepted, so a key can't point anywhere else. */
const KEY = /^events\/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/;

const blobConfigured = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);

function blobActive() {
  if (blobConfigured()) return true;
  // A deployed server's disk is temporary, so quietly saving there would lose files
  if (process.env.VERCEL) throw new Error("File storage isn't set up: connect a private Vercel Blob store to this project");
  return false;
}

const localPath = (key: string) => path.join(/*turbopackIgnore: true*/ process.cwd(), ".uploads", path.basename(key));

function check(key: string) {
  if (!KEY.test(key)) throw new Error("Invalid file key");
}

export async function putFile(key: string, data: Uint8Array, contentType: string) {
  check(key);
  if (blobActive()) {
    await put(key, Buffer.from(data), { access: "private", contentType, addRandomSuffix: false });
    return;
  }
  await mkdir(path.dirname(localPath(key)), { recursive: true });
  await writeFile(localPath(key), data, { flag: "wx" });
}

/** The file's contents, or null if it no longer exists. */
export async function getFile(key: string): Promise<ReadableStream<Uint8Array> | Uint8Array<ArrayBuffer> | null> {
  check(key);
  if (blobActive()) {
    // Bypass the storage cache, so a deleted file is gone at once
    const result = await get(key, { access: "private", useCache: false });
    return result?.statusCode === 200 ? result.stream : null;
  }
  try {
    return new Uint8Array(await readFile(localPath(key)));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

/** Delete a file. Succeeds if it's already gone. */
export async function removeFile(key: string) {
  check(key);
  if (blobActive()) await del(key);
  else await rm(localPath(key), { force: true });
}
