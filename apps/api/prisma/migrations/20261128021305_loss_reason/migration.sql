-- CreateEnum
CREATE TYPE "LossReason" AS ENUM ('PRICE', 'COMPETITOR', 'NO_RESPONSE', 'NOT_NOW', 'OTHER');

-- AlterTable
ALTER TABLE "conversation_stage_events" ADD COLUMN     "lossNote" TEXT,
ADD COLUMN     "lossReason" "LossReason";

-- AlterTable
ALTER TABLE "conversations" ADD COLUMN     "lossNote" TEXT,
ADD COLUMN     "lossReason" "LossReason";
