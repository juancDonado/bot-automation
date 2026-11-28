-- CreateEnum
CREATE TYPE "TagSource" AS ENUM ('USER', 'BOT');

-- AlterTable
ALTER TABLE "conversation_tag_links" ADD COLUMN     "source" "TagSource" NOT NULL DEFAULT 'USER';

-- AlterTable
ALTER TABLE "conversation_tags" ADD COLUMN     "aiDescription" TEXT;

-- AlterTable
ALTER TABLE "conversations" ADD COLUMN     "autoTaggedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "conversation_tag_dismissals" (
    "conversationId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversation_tag_dismissals_pkey" PRIMARY KEY ("conversationId","tagId")
);

-- CreateIndex
CREATE INDEX "conversation_tag_dismissals_tagId_idx" ON "conversation_tag_dismissals"("tagId");

-- AddForeignKey
ALTER TABLE "conversation_tag_dismissals" ADD CONSTRAINT "conversation_tag_dismissals_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_tag_dismissals" ADD CONSTRAINT "conversation_tag_dismissals_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "conversation_tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;
