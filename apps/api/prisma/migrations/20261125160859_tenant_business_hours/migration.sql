-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "businessHours" JSONB,
ADD COLUMN     "outOfHoursMessage" TEXT,
ADD COLUMN     "timeZone" TEXT NOT NULL DEFAULT 'America/Bogota';
