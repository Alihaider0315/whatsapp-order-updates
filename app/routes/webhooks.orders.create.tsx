import type { ActionFunctionArgs } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import {
  getSettings,
  renderTemplate,
  sendWhatsappMessage,
  DEFAULT_TEMPLATES,
} from "../whatsapp.server";

type OrderPayload = {
  name?: string;
  order_number?: number;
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

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic, payload } = await authenticate.webhook(request);
  console.log(`Received ${topic} webhook for ${shop}`);

  const settings = await getSettings(shop);
  if (settings && !settings.enabled) {
    console.log(`[whatsapp] order updates disabled for ${shop}, skipping`);
    return new Response();
  }

  const order = payload as OrderPayload;
  const recipient =
    order.customer?.phone ?? order.shipping_address?.phone ?? order.billing_address?.phone ?? order.phone;

  const message = renderTemplate(
    settings?.orderConfirmedTemplate ?? DEFAULT_TEMPLATES.orderConfirmedTemplate,
    {
      customer_name:
        [order.customer?.first_name, order.customer?.last_name].filter(Boolean).join(" ") || "there",
      order_name: order.name ?? (order.order_number ? `#${order.order_number}` : ""),
      shop_name: shop,
      total_price: order.total_price ? `${order.total_price} ${order.currency ?? ""}`.trim() : "",
      tracking_url: "",
      checkout_url: "",
    },
  );

  await sendWhatsappMessage({ shop, topic, recipientPhone: recipient, message });
  return new Response();
};
