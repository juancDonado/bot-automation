-- CreateEnum
CREATE TYPE "PipelineStageKind" AS ENUM ('OPEN', 'WON', 'LOST');

-- AlterTable
ALTER TABLE "conversations" ADD COLUMN     "dealValue" DECIMAL(14,2),
ADD COLUMN     "pipelineStageId" TEXT,
ADD COLUMN     "stageChangedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "pipeline_stages" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT,
    "preset" TEXT,
    "color" TEXT NOT NULL,
    "kind" "PipelineStageKind" NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pipeline_stages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversation_stage_events" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "toStageName" TEXT,
    "toStagePreset" TEXT,
    "toStageKind" "PipelineStageKind",
    "actorUserId" TEXT,
    "actorName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversation_stage_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pipeline_stages_tenantId_idx" ON "pipeline_stages"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "pipeline_stages_tenantId_name_key" ON "pipeline_stages"("tenantId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "pipeline_stages_tenantId_preset_key" ON "pipeline_stages"("tenantId", "preset");

-- CreateIndex
CREATE INDEX "conversation_stage_events_tenantId_conversationId_idx" ON "conversation_stage_events"("tenantId", "conversationId");

-- CreateIndex
CREATE INDEX "conversations_tenantId_pipelineStageId_idx" ON "conversations"("tenantId", "pipelineStageId");

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_pipelineStageId_fkey" FOREIGN KEY ("pipelineStageId") REFERENCES "pipeline_stages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pipeline_stages" ADD CONSTRAINT "pipeline_stages_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
