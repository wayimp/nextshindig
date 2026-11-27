-- CreateEnum
CREATE TYPE "ThemeStatus" AS ENUM ('PENDING', 'APPROVED');

-- AlterTable
ALTER TABLE "Theme" ADD COLUMN "status" "ThemeStatus" NOT NULL DEFAULT 'APPROVED',
ADD COLUMN "proposedById" TEXT;

-- AlterTable
ALTER TABLE "Event" ADD COLUMN "maybeFeatures" TEXT NOT NULL DEFAULT '[]',
ADD COLUMN "familyEvent" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "User" ADD COLUMN "hideMaybes" BOOLEAN NOT NULL DEFAULT true;
