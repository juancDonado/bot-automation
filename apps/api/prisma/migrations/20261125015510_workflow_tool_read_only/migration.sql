-- AlterTable
ALTER TABLE "tenant_workflow_tools" ADD COLUMN     "readOnly" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "locale" TEXT;
