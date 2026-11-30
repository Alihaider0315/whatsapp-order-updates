import type { ActionFunctionArgs } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import {
  getSettings,
  renderTemplate,
  sendWhatsappMessage,
  DEFAULT_TEMPLATES,
} from "../whatsapp.server";

type FulfillmentPayload = {
  order_id?: number;
  name?: string;
  tracking_url?: string | null;
  tracking_urls?: string[];
  destination?: { phone?: string | null } | null;
  recipient?: { phone?: string | null } | null;
};

/**
 * Shipping update. The fulfillments/create payload does not reliably carry
 * the customer's name/phone, so the recipient is taken from the fulfillment
 * destination when present; otherwise the message is logged as "skipped"
 * by sendWhatsappMessage. A fuller version would look the order up via the
 * Admin API (orders/{order_id}) using an offline session.
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic, payload } = await authenticate.webhook(request);
  console.log(`Received ${topic} webhook for ${shop}`);

  const settings = await getSettings(shop);
  if (settings && !settings.enabled) {
    return new Response();
  }

  const fulfillment = payload as FulfillmentPayload;
  const trackingUrl =
    fulfillment.tracking_url ?? fulfillment.tracking_urls?.[0] ?? "";

  const message = renderTemplate(
    settings?.shippedTemplate ?? DEFAULT_TEMPLATES.shippedTemplate,
    {
      customer_name: "there",
      order_name: fulfillment.name ?? "",
      shop_name: shop,
      total_price: "",
      tracking_url: trackingUrl,
      checkout_url: "",
    },
  );

  await sendWhatsappMessage({
    shop,
    topic,
    recipientPhone: fulfillment.destination?.phone ?? fulfillment.recipient?.phone,
    message,
  });
  return new Response();
};
