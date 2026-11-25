-- AlterEnum
ALTER TYPE "AssignmentEventType" ADD VALUE 'AUTO_ASSIGNED';

-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "autoAssign" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "isAvailable" BOOLEAN NOT NULL DEFAULT false;
