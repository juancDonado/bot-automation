-- CreateEnum
CREATE TYPE "MessageDeliveryStatus" AS ENUM ('PENDING', 'SENT');

-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "deliveryStatus" "MessageDeliveryStatus" NOT NULL DEFAULT 'SENT',
ADD COLUMN     "inReplyToExternalMessageId" TEXT;

-- CreateIndex
CREATE INDEX "messages_tenantId_inReplyToExternalMessageId_idx" ON "messages"("tenantId", "inReplyToExternalMessageId");

