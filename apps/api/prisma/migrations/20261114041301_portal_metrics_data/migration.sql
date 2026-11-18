-- AlterTable
ALTER TABLE "ai_tool_execution_logs" ADD COLUMN     "countedAsLead" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "tenant_workflow_tools" ADD COLUMN     "countsAsLead" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "conversation_handoffs" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversation_handoffs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "conversation_handoffs_tenantId_createdAt_idx" ON "conversation_handoffs"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "conversation_handoffs_conversationId_idx" ON "conversation_handoffs"("conversationId");

-- CreateIndex
CREATE INDEX "ai_tool_execution_logs_tenantId_createdAt_idx" ON "ai_tool_execution_logs"("tenantId", "createdAt");

-- Data: flag the existing lead tool and backfill history for the portal metrics.
UPDATE "tenant_workflow_tools" SET "countsAsLead" = true WHERE "name" = 'registrar_lead';

UPDATE "ai_tool_execution_logs" SET "countedAsLead" = true WHERE "toolName" = 'registrar_lead' AND "succeeded";

INSERT INTO "conversation_handoffs" ("id", "tenantId", "conversationId", "createdAt")
SELECT "id", "tenantId", "conversationId", "createdAt"
FROM "ai_tool_execution_logs"
WHERE "toolName" = 'escalate_to_human' AND "succeeded";
