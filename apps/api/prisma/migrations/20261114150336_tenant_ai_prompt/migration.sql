-- The AI prompt moves from each channel config to the tenant: the business is
-- one, whatever channel the customer writes from (portal design spec, 4.1).

-- 1. New column on tenants.
ALTER TABLE "tenants" ADD COLUMN "aiSystemPrompt" TEXT NOT NULL DEFAULT '';

-- 2. Copy each tenant's prompt: the WhatsApp one when present, else the oldest channel's.
UPDATE "tenants" AS t
SET "aiSystemPrompt" = c."aiSystemPrompt"
FROM (
  SELECT DISTINCT ON ("tenantId") "tenantId", "aiSystemPrompt"
  FROM "tenant_channel_configs"
  ORDER BY "tenantId", ("channel" = 'WHATSAPP') DESC, "createdAt"
) AS c
WHERE c."tenantId" = t."id";

-- 3. Drop the per-channel column (its data now lives on tenants).
ALTER TABLE "tenant_channel_configs" DROP COLUMN "aiSystemPrompt";
