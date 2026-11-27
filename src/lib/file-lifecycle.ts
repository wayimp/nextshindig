import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { putFile, removeFile } from "@/lib/storage";
import type { CleanFile } from "@/lib/attachments";

/**
 * Keeps stored files and database records in step. The rule: every stored file is either referenced by an Attachment,
 * or listed in FileDeletion until it's confirmed gone. So a crash or a storage outage can delay a deletion, but not
 * lose track of it.
 */

/** How long a new upload may wait to be attached to its event before it counts as abandoned. */
const ABANDONED_AFTER_MS = 60 * 60 * 1000;
const RETRY_BASE_MS = 5 * 60 * 1000;
const RETRY_MAX_MS = 24 * 60 * 60 * 1000;

const EXTENSION: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

/**
 * Upload a file ahead of saving its event. It is queued for deletion first; attaching it removes it from the queue
 * (see `keepFile`). If saving fails for any reason, the queue cleans it up.
 */
export async function stageFile(file: CleanFile): Promise<string> {
  const key = `events/${randomUUID()}.${EXTENSION[file.mime]}`;
  await db.fileDeletion.create({ data: { key, notBefore: new Date(Date.now() + ABANDONED_AFTER_MS) } });
  await putFile(key, file.data, file.mime);
  return key;
}

/** Include in the same transaction that creates the Attachment for a staged file. */
export const keepFile = (key: string) => db.fileDeletion.delete({ where: { key } });

/**
 * Delete queued files from storage. Runs right after anything that removes a file, and again from a daily job
 * to retry failures. Never throws.
 */
export async function purgeDeletedFiles(limit = 100) {
  const result = { removed: 0, failed: 0 };
  try {
    const due = await db.fileDeletion.findMany({ where: { notBefore: { lte: new Date() } }, orderBy: { notBefore: "asc" }, take: limit });
    for (const item of due) {
      try {
        // Never delete a file a record still points at
        if (!(await db.attachment.count({ where: { storageKey: item.key } }))) {
          await removeFile(item.key);
          result.removed++;
        }
        await db.fileDeletion.deleteMany({ where: { key: item.key } });
      } catch (e) {
        result.failed++;
        const wait = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** Math.min(item.attempts, 10));
        await db.fileDeletion.updateMany({
          where: { key: item.key },
          data: { attempts: { increment: 1 }, notBefore: new Date(Date.now() + wait) },
        });
        console.error(`[files] couldn't delete ${item.key} (attempt ${item.attempts + 1}):`, e instanceof Error ? e.message : e);
      }
    }
  } catch (e) {
    console.error("[files] cleanup failed:", e instanceof Error ? e.message : e);
  }
  return result;
}
