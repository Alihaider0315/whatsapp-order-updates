-- AlterTable
ALTER TABLE "WhatsappSettings" ADD COLUMN "callerNumber" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "CallLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "orderName" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL,
    "outcome" TEXT NOT NULL DEFAULT 'attempted',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE INDEX "CallLog_shop_createdAt_idx" ON "CallLog"("shop", "createdAt");

-- CreateIndex
CREATE INDEX "CallLog_shop_orderId_idx" ON "CallLog"("shop", "orderId");
