import type { ActionFunctionArgs } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import {
  getSettings,
  renderTemplate,
  sendWhatsappMessage,
  DEFAULT_TEMPLATES,
} from "../whatsapp.server";

type CheckoutPayload = {
  abandoned_checkout_url?: string;
  total_price?: string;
  currency?: string;
  phone?: string | null;
  customer?: {
    first_name?: string;
    last_name?: string;
    phone?: string | null;
  } | null;
  shipping_address?: { phone?: string | null } | null;
  billing_address?: { phone?: string | null } | null;
};

/**
 * Abandoned-cart recovery.
 *
 * MVP LIMIT: Shopify's checkouts/create topic fires when a checkout is
 * *created*, not when it is abandoned, and this app has no job queue yet —
 * so the message is prepared/logged immediately (status "prepared" unless a
 * Cloud API token is configured). Before real-world use, delay delivery
 * (e.g. 1 hour via a queue/cron), skip checkouts that converted to orders,
 * and respect customer marketing consent. See README "Known MVP limits".
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic, payload } = await authenticate.webhook(request);
  console.log(`Received ${topic} webhook for ${shop}`);

  const settings = await getSettings(shop);
  if (settings && !settings.enabled) {
    return new Response();
  }

  const checkout = payload as CheckoutPayload;
  const recipient =
    checkout.customer?.phone ?? checkout.shipping_address?.phone ?? checkout.billing_address?.phone ?? checkout.phone;

  const message = renderTemplate(
    settings?.abandonedCartTemplate ?? DEFAULT_TEMPLATES.abandonedCartTemplate,
    {
      customer_name:
        [checkout.customer?.first_name, checkout.customer?.last_name].filter(Boolean).join(" ") || "there",
      order_name: "",
      shop_name: shop,
      total_price: checkout.total_price ? `${checkout.total_price} ${checkout.currency ?? ""}`.trim() : "",
      tracking_url: "",
      checkout_url: checkout.abandoned_checkout_url ?? "",
    },
  );

  await sendWhatsappMessage({ shop, topic, recipientPhone: recipient, message });
  return new Response();
};
