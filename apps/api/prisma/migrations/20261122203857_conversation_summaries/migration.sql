-- CreateEnum
CREATE TYPE "SummaryTrigger" AS ENUM ('HANDOFF', 'MANUAL');

-- CreateTable
CREATE TABLE "conversation_summaries" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "trigger" "SummaryTrigger" NOT NULL,
    "requestedByUserId" TEXT,
    "requestedByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversation_summaries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "conversation_summaries_tenantId_conversationId_createdAt_idx" ON "conversation_summaries"("tenantId", "conversationId", "createdAt");
