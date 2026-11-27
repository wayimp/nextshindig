-- Safety stop: never throw away file contents. If any exist, they must be copied to storage before this runs.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Attachment" WHERE "data" IS NOT NULL) THEN
    RAISE EXCEPTION 'Attachment rows still contain file data; copy them to file storage before applying this migration';
  END IF;
END $$;

-- AlterTable
ALTER TABLE "Attachment" DROP COLUMN "data",
ADD COLUMN "storageKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Attachment_storageKey_key" ON "Attachment"("storageKey");

-- CreateTable
CREATE TABLE "FileDeletion" (
    "key" TEXT NOT NULL,
    "notBefore" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "FileDeletion_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "FileDeletion_notBefore_idx" ON "FileDeletion"("notBefore");

-- Whenever a record stops pointing at a stored file, queue that file for deletion. A trigger also catches the
-- cascades the app never sees, such as an event or a member being deleted. Prisma doesn't track triggers:
-- keep this if the table is ever recreated.
CREATE FUNCTION queue_file_deletion() RETURNS trigger AS $$
BEGIN
  IF OLD."storageKey" IS NOT NULL AND (TG_OP = 'DELETE' OR NEW."storageKey" IS DISTINCT FROM OLD."storageKey") THEN
    INSERT INTO "FileDeletion" ("key", "notBefore") VALUES (OLD."storageKey", (now() at time zone 'utc'))
    ON CONFLICT ("key") DO UPDATE SET "notBefore" = EXCLUDED."notBefore";
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Attachment_queue_file_deletion"
AFTER DELETE OR UPDATE OF "storageKey" ON "Attachment"
FOR EACH ROW EXECUTE FUNCTION queue_file_deletion();
