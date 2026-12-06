-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "WhatsappSettings" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "phoneNumber" TEXT NOT NULL DEFAULT '',
    "orderConfirmedTemplate" TEXT NOT NULL DEFAULT 'Assalam-o-Alaikum {{customer_name}}! Your order {{order_name}} at {{shop_name}} is confirmed. Total: {{total_price}}. We will message you again when it ships. Thank you!',
    "shippedTemplate" TEXT NOT NULL DEFAULT 'Good news {{customer_name}}! Your order {{order_name}} from {{shop_name}} has shipped. Tracking: {{tracking_url}}',
    "abandonedCartTemplate" TEXT NOT NULL DEFAULT 'Hi {{customer_name}}, you left something in your cart at {{shop_name}}. Complete your order here: {{checkout_url}} — need help? Just reply to this message.',
    "chatButtonEnabled" BOOLEAN NOT NULL DEFAULT true,
    "chatButtonText" TEXT NOT NULL DEFAULT 'Chat with us on WhatsApp',
    "callerNumber" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsappSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CallLog" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "orderName" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL,
    "outcome" TEXT NOT NULL DEFAULT 'attempted',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CallLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsappMessageLog" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "recipient" TEXT NOT NULL DEFAULT '',
    "message" TEXT NOT NULL,
    "waMeUrl" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WhatsappMessageLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "isOnline" BOOLEAN NOT NULL DEFAULT false,
    "scope" TEXT,
    "expires" TIMESTAMP(3),
    "accessToken" TEXT NOT NULL,
    "userId" BIGINT,
    "firstName" TEXT,
    "lastName" TEXT,
    "email" TEXT,
    "accountOwner" BOOLEAN NOT NULL DEFAULT false,
    "locale" TEXT,
    "collaborator" BOOLEAN DEFAULT false,
    "emailVerified" BOOLEAN DEFAULT false,
    "refreshToken" TEXT,
    "refreshTokenExpires" TIMESTAMP(3),

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WhatsappSettings_shop_key" ON "WhatsappSettings"("shop");

-- CreateIndex
CREATE INDEX "CallLog_shop_createdAt_idx" ON "CallLog"("shop", "createdAt");

-- CreateIndex
CREATE INDEX "CallLog_shop_orderId_idx" ON "CallLog"("shop", "orderId");

-- CreateIndex
CREATE INDEX "WhatsappMessageLog_shop_createdAt_idx" ON "WhatsappMessageLog"("shop", "createdAt");

