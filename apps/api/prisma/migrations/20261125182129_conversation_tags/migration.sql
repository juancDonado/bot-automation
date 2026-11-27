-- CreateTable
CREATE TABLE "conversation_tags" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "conversation_tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversation_tag_links" (
    "conversationId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversation_tag_links_pkey" PRIMARY KEY ("conversationId","tagId")
);

-- CreateIndex
CREATE UNIQUE INDEX "conversation_tags_tenantId_name_key" ON "conversation_tags"("tenantId", "name");

-- CreateIndex
CREATE INDEX "conversation_tag_links_tagId_idx" ON "conversation_tag_links"("tagId");

-- AddForeignKey
ALTER TABLE "conversation_tags" ADD CONSTRAINT "conversation_tags_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_tag_links" ADD CONSTRAINT "conversation_tag_links_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_tag_links" ADD CONSTRAINT "conversation_tag_links_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "conversation_tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;
