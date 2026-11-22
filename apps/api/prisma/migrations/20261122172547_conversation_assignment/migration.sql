-- CreateEnum
CREATE TYPE "AssignmentEventType" AS ENUM ('TAKEN', 'TRANSFERRED', 'RELEASED');

-- AlterTable
ALTER TABLE "conversations" ADD COLUMN     "assignedAt" TIMESTAMP(3),
ADD COLUMN     "assignedUserId" TEXT;

-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "sentByName" TEXT,
ADD COLUMN     "sentByUserId" TEXT;

-- CreateTable
CREATE TABLE "conversation_assignment_events" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "type" "AssignmentEventType" NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "fromName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversation_assignment_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "conversation_assignment_events_tenantId_conversationId_idx" ON "conversation_assignment_events"("tenantId", "conversationId");

-- CreateIndex
CREATE INDEX "conversations_tenantId_status_assignedUserId_idx" ON "conversations"("tenantId", "status", "assignedUserId");

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_assignedUserId_fkey" FOREIGN KEY ("assignedUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
