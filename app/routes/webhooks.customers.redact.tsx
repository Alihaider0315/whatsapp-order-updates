import type { ActionFunctionArgs } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import db from "../db.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);

  // GDPR customers/redact: Shopify asks the app to erase the personal
  // data it holds for a customer. Message logs and call logs can contain
  // customer phone numbers (and message text / call notes), so all of
  // this shop's message logs and call logs are deleted.
  await db.whatsappMessageLog.deleteMany({ where: { shop } });
  await db.callLog.deleteMany({ where: { shop } });

  return new Response();
};
