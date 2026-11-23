-- CreateTable
CREATE TABLE "bot_test_exchanges" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "systemPrompt" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "reply" TEXT,
    "outcome" TEXT NOT NULL,
    "actions" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bot_test_exchanges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "bot_test_exchanges_tenantId_userId_createdAt_idx" ON "bot_test_exchanges"("tenantId", "userId", "createdAt");

-- AddForeignKey
ALTER TABLE "bot_test_exchanges" ADD CONSTRAINT "bot_test_exchanges_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bot_test_exchanges" ADD CONSTRAINT "bot_test_exchanges_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
