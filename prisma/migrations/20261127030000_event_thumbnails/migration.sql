-- CreateEnum
CREATE TYPE "AttachmentKind" AS ENUM ('FILE', 'THUMBNAIL');

-- AlterTable: existing uploads are all documents/photos
ALTER TABLE "Attachment" ADD COLUMN "kind" "AttachmentKind" NOT NULL DEFAULT 'FILE';

-- AlterTable: the chosen stock picture (null = picked to match the event type)
ALTER TABLE "Event" ADD COLUMN "image" TEXT;

-- One of each kind per event
DROP INDEX "Attachment_eventId_key";
CREATE UNIQUE INDEX "Attachment_eventId_kind_key" ON "Attachment"("eventId", "kind");
