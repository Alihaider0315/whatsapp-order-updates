import type { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { redirect } from "@remix-run/node";
import { Form, useLoaderData, useNavigation } from "@remix-run/react";
import {
  Badge,
  Banner,
  BlockStack,
  Button,
  Card,
  Layout,
  Link,
  List,
  Page,
  Text,
} from "@shopify/polaris";
import { TitleBar } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { sendWhatsappMessage } from "../whatsapp.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const settings = await db.whatsappSettings.findUnique({
    where: { shop: session.shop },
  });
  const recentMessages = await db.whatsappMessageLog.findMany({
    where: { shop: session.shop },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  return {
    configured: Boolean(settings?.phoneNumber),
    enabled: settings?.enabled ?? false,
    phoneNumber: settings?.phoneNumber ?? "",
    chatButtonEnabled: settings?.chatButtonEnabled ?? false,
    retried: new URL(request.url).searchParams.get("retried") === "1",
    retryError: new URL(request.url).searchParams.get("error") === "1",
    recentMessages: recentMessages.map((m) => ({
      id: m.id,
      topic: m.topic,
      status: m.status,
      recipient: m.recipient,
      waMeUrl: m.waMeUrl,
      createdAt: m.createdAt.toISOString(),
    })),
  };
};

/**
 * Retry a failed message. Re-sends the exact stored message (same topic,
 * recipient and text) through sendWhatsappMessage(), which logs the new
 * attempt as its own entry — the failed entry stays in the log as history.
 * Only entries that belong to this shop and are actually "failed" can be
 * retried; anything else redirects back with ?error=1.
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();

  if (form.get("intent") !== "retry") {
    return redirect("/app?error=1");
  }

  const messageId = String(form.get("messageId") ?? "");
  const entry = await db.whatsappMessageLog.findFirst({
    where: { id: messageId, shop: session.shop },
  });

  if (!entry || entry.status !== "failed" || !entry.recipient) {
    return redirect("/app?error=1");
  }

  await sendWhatsappMessage({
    shop: session.shop,
    topic: entry.topic,
    recipientPhone: entry.recipient,
    message: entry.message,
  });

  return redirect("/app?retried=1");
};

export default function Index() {
  const data = useLoaderData<typeof loader>();
  const navigation = useNavigation();
  const retryingId =
    navigation.state === "submitting"
      ? String(navigation.formData?.get("messageId") ?? "")
      : "";

  return (
    <Page>
      <TitleBar title="WhatsApp Order Updates & Chat" />
      <BlockStack gap="500">
        {data.retried ? (
          <Banner tone="success">
            Message retried — the new attempt appears at the top of Recent
            messages.
          </Banner>
        ) : null}
        {data.retryError ? (
          <Banner tone="critical">
            That message could not be retried (it may no longer be a failed
            message for this shop).
          </Banner>
        ) : null}
        <Layout>
          <Layout.Section>
            <Card>
              <BlockStack gap="400">
                <Text as="h2" variant="headingMd">
                  WhatsApp updates for your orders
                </Text>
                <Text as="p" variant="bodyMd">
                  Send order confirmation, shipping and abandoned-cart
                  messages on WhatsApp — the channel customers in Pakistan,
                  the UAE and India actually read — and add a floating
                  WhatsApp chat button to your storefront. No paid messaging
                  provider is required: messages are prepared as wa.me links
                  you can send free from WhatsApp Business, or delivered
                  automatically if you connect the free WhatsApp Cloud API.
                </Text>
                {data.configured ? (
                  <Text as="p" variant="bodyMd">
                    Status:{" "}
                    <Badge tone={data.enabled ? "success" : "attention"}>
                      {data.enabled ? "Enabled" : "Disabled"}
                    </Badge>{" "}
                    Number: {data.phoneNumber} · Chat button:{" "}
                    {data.chatButtonEnabled ? "on" : "off"}
                  </Text>
                ) : (
                  <Text as="p" variant="bodyMd">
                    Start by adding your WhatsApp Business number and message
                    templates.
                  </Text>
                )}
                <Button url="/app/whatsapp-settings" variant="primary">
                  Open WhatsApp settings
                </Button>
              </BlockStack>
            </Card>

            <Card>
              <BlockStack gap="300">
                <Text as="h2" variant="headingMd">
                  COD call fallback
                </Text>
                <Text as="p" variant="bodyMd">
                  Cash-on-delivery customer not replying on WhatsApp? Open
                  the orders list, tap to call them from your own phone or
                  softphone before the parcel ships, and log the outcome —
                  fewer failed deliveries, no second tool needed.
                </Text>
                <Button url="/app/orders">Open Orders & COD calls</Button>
              </BlockStack>
            </Card>

            <Card>
              <BlockStack gap="300">
                <Text as="h2" variant="headingMd">
                  Recent messages
                </Text>
                {data.recentMessages.length === 0 ? (
                  <Text as="p" variant="bodyMd">
                    No messages yet. They appear here when an order, shipment
                    or checkout webhook arrives.
                  </Text>
                ) : (
                  <List>
                    {data.recentMessages.map((m) => (
                      <List.Item key={m.id}>
                        {m.topic} — {m.status}
                        {m.recipient ? ` — ${m.recipient}` : ""} —{" "}
                        {new Date(m.createdAt).toLocaleString()}
                        {m.waMeUrl ? (
                          <>
                            {" · "}
                            <Link url={m.waMeUrl} target="_blank" removeUnderline>
                              Open wa.me link
                            </Link>
                          </>
                        ) : null}
                        {m.status === "failed" ? (
                          <Form method="post">
                            <input type="hidden" name="intent" value="retry" />
                            <input type="hidden" name="messageId" value={m.id} />
                            <Button
                              submit
                              size="slim"
                              loading={retryingId === m.id}
                            >
                              Retry
                            </Button>
                          </Form>
                        ) : null}
                      </List.Item>
                    ))}
                  </List>
                )}
              </BlockStack>
            </Card>
          </Layout.Section>
        </Layout>
      </BlockStack>
    </Page>
  );
}
