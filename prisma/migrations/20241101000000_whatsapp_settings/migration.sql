-- CreateTable
CREATE TABLE "WhatsappSettings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "phoneNumber" TEXT NOT NULL DEFAULT '',
    "orderConfirmedTemplate" TEXT NOT NULL DEFAULT 'Assalam-o-Alaikum {{customer_name}}! Your order {{order_name}} at {{shop_name}} is confirmed. Total: {{total_price}}. We will message you again when it ships. Thank you!',
    "shippedTemplate" TEXT NOT NULL DEFAULT 'Good news {{customer_name}}! Your order {{order_name}} from {{shop_name}} has shipped. Tracking: {{tracking_url}}',
    "abandonedCartTemplate" TEXT NOT NULL DEFAULT 'Hi {{customer_name}}, you left something in your cart at {{shop_name}}. Complete your order here: {{checkout_url}} — need help? Just reply to this message.',
    "chatButtonEnabled" BOOLEAN NOT NULL DEFAULT true,
    "chatButtonText" TEXT NOT NULL DEFAULT 'Chat with us on WhatsApp',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "WhatsappSettings_shop_key" ON "WhatsappSettings"("shop");

-- CreateTable
CREATE TABLE "WhatsappMessageLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "recipient" TEXT NOT NULL DEFAULT '',
    "message" TEXT NOT NULL,
    "waMeUrl" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX "WhatsappMessageLog_shop_createdAt_idx" ON "WhatsappMessageLog"("shop", "createdAt");
