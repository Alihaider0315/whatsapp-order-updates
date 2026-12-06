import db from "./db.server";

/**
 * WhatsApp sending — no paid provider required for the MVP.
 *
 * Two delivery modes, chosen purely by environment:
 *
 * 1. No token configured (default MVP):
 *    The message is rendered, a https://wa.me/<customer>?text=... link is
 *    built, and both are written to WhatsappMessageLog with status
 *    "prepared". The merchant can open that link in the admin/logs and send
 *    from their own WhatsApp Business app — free, no provider account.
 *
 * 2. WhatsApp Cloud API configured (free Meta developer tier):
 *    Set WHATSAPP_API_TOKEN and WHATSAPP_PHONE_NUMBER_ID (the *sender*
 *    number id from Meta's WhatsApp Manager). Messages are POSTed to the
 *    Graph API as free-form text. NOTE: outside WhatsApp's 24-hour customer
 *    service window, Meta requires pre-approved template messages — moving
 *    these texts to approved Cloud API templates is a pre-launch step
 *    (see README). A Twilio sender can be added later behind this same
 *    function; nothing else in the app needs to change.
 */

export const DEFAULT_TEMPLATES = {
  orderConfirmedTemplate:
    "Assalam-o-Alaikum {{customer_name}}! Your order {{order_name}} at {{shop_name}} is confirmed. Total: {{total_price}}. We will message you again when it ships. Thank you!",
  shippedTemplate:
    "Good news {{customer_name}}! Your order {{order_name}} from {{shop_name}} has shipped. Tracking: {{tracking_url}}",
  abandonedCartTemplate:
    "Hi {{customer_name}}, you left something in your cart at {{shop_name}}. Complete your order here: {{checkout_url}} — need help? Just reply to this message.",
};

/** Keep digits only — wa.me and the Cloud API want full international format, e.g. 923001234567. */
export function normalizePhone(raw: string | null | undefined): string {
  return (raw ?? "").replace(/\D/g, "");
}

/**
 * Cash-on-delivery detection from an order's payment gateway names.
 * Shopify reports manual payment methods by their merchant-given name,
 * which for COD is almost always "Cash on Delivery (COD)" or similar.
 */
export function isCodOrder(
  paymentGatewayNames: string[] | null | undefined,
): boolean {
  return (paymentGatewayNames ?? []).some((name) =>
    /cod|cash on delivery/i.test(name),
  );
}

export function renderTemplate(
  template: string,
  vars: Record<string, string | number | null | undefined>,
): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_match, key: string) =>
    vars[key] == null ? "" : String(vars[key]),
  );
}

export function buildWaMeUrl(phone: string, message: string): string {
  const digits = normalizePhone(phone);
  if (!digits) return "";
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export async function getSettings(shop: string) {
  return db.whatsappSettings.findUnique({ where: { shop } });
}

type SendResult = { status: "prepared" | "sent" | "failed" | "skipped"; waMeUrl: string };

export async function sendWhatsappMessage(args: {
  shop: string;
  topic: string;
  recipientPhone: string | null | undefined;
  message: string;
}): Promise<SendResult> {
  const recipient = normalizePhone(args.recipientPhone);
  const waMeUrl = buildWaMeUrl(recipient, args.message);

  if (!recipient) {
    await db.whatsappMessageLog.create({
      data: { shop: args.shop, topic: args.topic, recipient: "", message: args.message, waMeUrl: "", status: "skipped" },
    });
    console.log(`[whatsapp] ${args.topic} for ${args.shop}: skipped (no customer phone)`);
    return { status: "skipped", waMeUrl: "" };
  }

  const token = process.env.WHATSAPP_API_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

  if (!token || !phoneNumberId) {
    await db.whatsappMessageLog.create({
      data: { shop: args.shop, topic: args.topic, recipient, message: args.message, waMeUrl, status: "prepared" },
    });
    console.log(`[whatsapp] ${args.topic} for ${args.shop}: prepared (no Cloud API token) -> ${waMeUrl}`);
    return { status: "prepared", waMeUrl };
  }

  try {
    const response = await fetch(
      `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: recipient,
          type: "text",
          text: { body: args.message },
        }),
      },
    );
    const ok = response.ok;
    await db.whatsappMessageLog.create({
      data: {
        shop: args.shop,
        topic: args.topic,
        recipient,
        message: args.message,
        waMeUrl,
        status: ok ? "sent" : "failed",
      },
    });
    if (!ok) {
      console.error(`[whatsapp] Cloud API rejected ${args.topic} for ${args.shop}: ${response.status} ${await response.text()}`);
    }
    return { status: ok ? "sent" : "failed", waMeUrl };
  } catch (error) {
    await db.whatsappMessageLog.create({
      data: { shop: args.shop, topic: args.topic, recipient, message: args.message, waMeUrl, status: "failed" },
    });
    console.error(`[whatsapp] Cloud API error for ${args.shop}:`, error);
    return { status: "failed", waMeUrl };
  }
}
