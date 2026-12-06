import { useState } from "react";
import { redirect } from "@remix-run/node";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { Form, useLoaderData, useNavigation } from "@remix-run/react";
import {
  Banner,
  BlockStack,
  Button,
  Card,
  Checkbox,
  Layout,
  Page,
  Text,
  TextField,
} from "@shopify/polaris";
import { TitleBar } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { DEFAULT_TEMPLATES, normalizePhone } from "../whatsapp.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const settings = await db.whatsappSettings.findUnique({
    where: { shop: session.shop },
  });

  return {
    shop: session.shop,
    enabled: settings?.enabled ?? true,
    phoneNumber: settings?.phoneNumber ?? "",
    orderConfirmedTemplate:
      settings?.orderConfirmedTemplate ?? DEFAULT_TEMPLATES.orderConfirmedTemplate,
    shippedTemplate:
      settings?.shippedTemplate ?? DEFAULT_TEMPLATES.shippedTemplate,
    abandonedCartTemplate:
      settings?.abandonedCartTemplate ?? DEFAULT_TEMPLATES.abandonedCartTemplate,
    chatButtonEnabled: settings?.chatButtonEnabled ?? true,
    chatButtonText: settings?.chatButtonText ?? "Chat with us on WhatsApp",
    callerNumber: settings?.callerNumber ?? "",
    saved: new URL(request.url).searchParams.get("saved") === "1",
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const form = await request.formData();
  const str = (name: string) => String(form.get(name) ?? "").trim();
  const bool = (name: string) => form.get(name) === "true";

  const data = {
    enabled: bool("enabled"),
    phoneNumber: normalizePhone(str("phoneNumber")),
    orderConfirmedTemplate: str("orderConfirmedTemplate"),
    shippedTemplate: str("shippedTemplate"),
    abandonedCartTemplate: str("abandonedCartTemplate"),
    chatButtonEnabled: bool("chatButtonEnabled"),
    chatButtonText: str("chatButtonText") || "Chat with us on WhatsApp",
    callerNumber: normalizePhone(str("callerNumber")),
  };

  await db.whatsappSettings.upsert({
    where: { shop: session.shop },
    create: { shop: session.shop, ...data },
    update: data,
  });

  // Publish the merchant number + chat-button state as shop metafields so
  // the theme extension can read them on the storefront. Best effort: the
  // settings save must not fail if the metafield write does.
  try {
    const shopResponse = await admin.graphql(`#graphql
      query { shop { id } }`);
    const shopJson = await shopResponse.json();
    const shopId = shopJson.data?.shop?.id;
    if (shopId) {
      await admin.graphql(
        `#graphql
          mutation metafieldsSet($metafields: [MetafieldsSetInput!]!) {
            metafieldsSet(metafields: $metafields) {
              userErrors { field message }
            }
          }`,
        {
          variables: {
            metafields: [
              {
                ownerId: shopId,
                namespace: "whatsapp_order_updates",
                key: "phone_number",
                type: "single_line_text_field",
                value: data.phoneNumber,
              },
              {
                ownerId: shopId,
                namespace: "whatsapp_order_updates",
                key: "chat_button_text",
                type: "single_line_text_field",
                value: data.chatButtonText,
              },
            ],
          },
        },
      );
    }
  } catch (error) {
    console.error("WhatsApp settings: shop metafield sync failed", error);
  }

  return redirect("/app/whatsapp-settings?saved=1");
};

export default function WhatsappSettingsPage() {
  const initial = useLoaderData<typeof loader>();
  const navigation = useNavigation();
  const saving = navigation.state === "submitting";

  const [enabled, setEnabled] = useState(initial.enabled);
  const [phoneNumber, setPhoneNumber] = useState(initial.phoneNumber);
  const [orderConfirmed, setOrderConfirmed] = useState(initial.orderConfirmedTemplate);
  const [shipped, setShipped] = useState(initial.shippedTemplate);
  const [abandoned, setAbandoned] = useState(initial.abandonedCartTemplate);
  const [chatEnabled, setChatEnabled] = useState(initial.chatButtonEnabled);
  const [chatText, setChatText] = useState(initial.chatButtonText);
  const [callerNumber, setCallerNumber] = useState(initial.callerNumber);

  return (
    <Page>
      <TitleBar title="WhatsApp settings" />
      <Layout>
        <Layout.Section>
          <BlockStack gap="500">
            {initial.saved ? (
              <Banner tone="success">Settings saved.</Banner>
            ) : null}
            <Form method="post">
              <BlockStack gap="500">
                <Card>
                  <BlockStack gap="400">
                    <Text as="h2" variant="headingMd">
                      Your WhatsApp Business number
                    </Text>
                    <Checkbox
                      label="Enable WhatsApp order updates"
                      checked={enabled}
                      onChange={setEnabled}
                    />
                    {/* Polaris Checkbox renders no form field here, so a
                        hidden input carries the real boolean value. */}
                    <input type="hidden" name="enabled" value={String(enabled)} />
                    <TextField
                      label="WhatsApp number (full international format)"
                      name="phoneNumber"
                      value={phoneNumber}
                      onChange={setPhoneNumber}
                      autoComplete="tel"
                      helpText="Digits only, with country code — e.g. 923001234567 (PK), 971501234567 (UAE), 919876543210 (India). This is the number customers chat with; order updates are prepared/sent for the customer's own number."
                    />
                  </BlockStack>
                </Card>

                <Card>
                  <BlockStack gap="400">
                    <Text as="h2" variant="headingMd">
                      Message templates
                    </Text>
                    <Text as="p" variant="bodyMd">
                      Placeholders: {"{{customer_name}}"}, {"{{order_name}}"},{" "}
                      {"{{shop_name}}"}, {"{{total_price}}"}, {"{{tracking_url}}"},{" "}
                      {"{{checkout_url}}"}.
                    </Text>
                    <TextField
                      label="Order confirmed"
                      name="orderConfirmedTemplate"
                      value={orderConfirmed}
                      onChange={setOrderConfirmed}
                      multiline={3}
                      autoComplete="off"
                    />
                    <TextField
                      label="Order shipped"
                      name="shippedTemplate"
                      value={shipped}
                      onChange={setShipped}
                      multiline={3}
                      autoComplete="off"
                    />
                    <TextField
                      label="Abandoned cart"
                      name="abandonedCartTemplate"
                      value={abandoned}
                      onChange={setAbandoned}
                      multiline={3}
                      autoComplete="off"
                    />
                  </BlockStack>
                </Card>

                <Card>
                  <BlockStack gap="400">
                    <Text as="h2" variant="headingMd">
                      Business caller number (COD call fallback)
                    </Text>
                    <Text as="p" variant="bodyMd">
                      When a cash-on-delivery customer does not reply on
                      WhatsApp, a quick call before the parcel ships saves
                      the delivery. On the “Orders &amp; COD calls” page you
                      can tap to call the customer and log the outcome.
                    </Text>
                    <TextField
                      label="Business caller number"
                      name="callerNumber"
                      value={callerNumber}
                      onChange={setCallerNumber}
                      autoComplete="tel"
                      helpText="The number YOU call customers from — your mobile, landline, or a virtual number from a voice provider (e.g. Dial or Twilio). Honest note: this app does not place calls itself. “Call customer” opens your phone or softphone dialer with the customer's number, and the attempt is logged in the app. Calling from inside the app would need your own voice-provider account — a future step."
                    />
                  </BlockStack>
                </Card>

                <Card>
                  <BlockStack gap="400">
                    <Text as="h2" variant="headingMd">
                      Storefront chat button
                    </Text>
                    <Checkbox
                      label="Show the WhatsApp chat button on the storefront"
                      checked={chatEnabled}
                      onChange={setChatEnabled}
                    />
                    <input type="hidden" name="chatButtonEnabled" value={String(chatEnabled)} />
                    <TextField
                      label="Button text"
                      name="chatButtonText"
                      value={chatText}
                      onChange={setChatText}
                      autoComplete="off"
                      helpText="After saving, add the “WhatsApp chat button” app embed / block in Theme editor → App embeds, so it appears on your store."
                    />
                    <Button submit variant="primary" loading={saving}>
                      Save settings
                    </Button>
                  </BlockStack>
                </Card>
              </BlockStack>
            </Form>
          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
