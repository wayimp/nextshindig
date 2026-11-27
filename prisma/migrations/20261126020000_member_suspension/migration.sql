-- AlterEnum
ALTER TYPE "AccountStatus" ADD VALUE 'SUSPENDED';

-- AlterTable: who suspended the member, so only they (or an admin) can reinstate them
ALTER TABLE "User" ADD COLUMN "suspendedById" TEXT;
