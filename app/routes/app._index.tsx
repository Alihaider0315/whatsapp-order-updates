import type { LoaderFunctionArgs } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";
import {
  Badge,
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

export default function Index() {
  const data = useLoaderData<typeof loader>();

  return (
    <Page>
      <TitleBar title="WhatsApp Order Updates & Chat" />
      <BlockStack gap="500">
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
