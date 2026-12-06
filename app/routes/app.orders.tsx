import { useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { redirect } from "@remix-run/node";
import { Form, useLoaderData, useNavigation } from "@remix-run/react";
import {
  Badge,
  Banner,
  BlockStack,
  Button,
  Card,
  InlineStack,
  Layout,
  Link,
  List,
  Page,
  Select,
  Text,
  TextField,
} from "@shopify/polaris";
import { TitleBar } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { CALL_OUTCOMES, isValidCallOutcome } from "../call-outcomes";
import { isCodOrder, normalizePhone } from "../whatsapp.server";

const OUTCOME_OPTIONS = CALL_OUTCOMES.map((o) => ({
  label: o.label,
  value: o.value,
}));

function outcomeLabel(value: string): string {
  return CALL_OUTCOMES.find((o) => o.value === value)?.label ?? value;
}

type OrderNode = {
  id: string;
  name: string;
  createdAt: string;
  displayFinancialStatus: string | null;
  paymentGatewayNames: string[] | null;
  customer: { displayName: string | null; phone: string | null } | null;
  shippingAddress: { phone: string | null; name: string | null } | null;
  billingAddress: { phone: string | null } | null;
  totalPriceSet: {
    shopMoney: { amount: string; currencyCode: string };
  } | null;
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = session.shop;

  const settings = await db.whatsappSettings.findUnique({ where: { shop } });

  // Recent orders straight from the Shopify Admin API (read_orders scope,
  // already granted to this app). Customer phone comes from the shipping
  // address first, then the customer record, then billing.
  let ordersError = false;
  let orderNodes: OrderNode[] = [];
  try {
    const response = await admin.graphql(
      `#graphql
        query {
          orders(first: 25, sortKey: CREATED_AT, reverse: true) {
            nodes {
              id
              name
              createdAt
              displayFinancialStatus
              paymentGatewayNames
              customer { displayName phone }
              shippingAddress { phone name }
              billingAddress { phone }
              totalPriceSet { shopMoney { amount currencyCode } }
            }
          }
        }`,
    );
    const json = await response.json();
    orderNodes = json.data?.orders?.nodes ?? [];
    if (json.errors) ordersError = true;
  } catch (error) {
    console.error("Orders page: orders query failed", error);
    ordersError = true;
  }

  // Which customer numbers has this app already messaged on WhatsApp?
  // (The app can see what it sent; it cannot see who replied — wa.me and
  // free-form Cloud API messages carry no reply tracking.)
  const messaged = await db.whatsappMessageLog.findMany({
    where: { shop, recipient: { not: "" } },
    select: { recipient: true },
    distinct: ["recipient"],
  });
  const messagedPhones = new Set(messaged.map((m) => m.recipient));

  const orderIds = orderNodes.map((o) => o.id);
  const logsForOrders = orderIds.length
    ? await db.callLog.findMany({
        where: { shop, orderId: { in: orderIds } },
        orderBy: { createdAt: "desc" },
      })
    : [];
  const latestCallByOrder = new Map<string, (typeof logsForOrders)[number]>();
  for (const log of logsForOrders) {
    if (!latestCallByOrder.has(log.orderId)) {
      latestCallByOrder.set(log.orderId, log);
    }
  }

  const recentCallLogs = await db.callLog.findMany({
    where: { shop },
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  const url = new URL(request.url);
  return {
    callerNumber: settings?.callerNumber ?? "",
    ordersError,
    logged: url.searchParams.get("logged") === "1",
    updated: url.searchParams.get("updated") === "1",
    actionError: url.searchParams.get("error") === "1",
    orders: orderNodes.map((o) => {
      const rawPhone =
        o.shippingAddress?.phone ?? o.customer?.phone ?? o.billingAddress?.phone;
      const phone = normalizePhone(rawPhone);
      const cod = isCodOrder(o.paymentGatewayNames);
      const hasWhatsappMessage = phone ? messagedPhones.has(phone) : false;
      const latest = latestCallByOrder.get(o.id);
      return {
        id: o.id,
        name: o.name,
        createdAt: o.createdAt,
        financialStatus: o.displayFinancialStatus ?? "",
        cod,
        gateways: (o.paymentGatewayNames ?? []).join(", "),
        customerName:
          o.shippingAddress?.name ?? o.customer?.displayName ?? "Customer",
        phone,
        total: o.totalPriceSet
          ? `${o.totalPriceSet.shopMoney.amount} ${o.totalPriceSet.shopMoney.currencyCode}`
          : "",
        hasWhatsappMessage,
        // The call fallback targets COD orders and orders this app has
        // not messaged on WhatsApp yet.
        needsCall: Boolean(phone) && (cod || !hasWhatsappMessage),
        latestCall: latest
          ? {
              outcome: latest.outcome,
              createdAt: latest.createdAt.toISOString(),
            }
          : null,
      };
    }),
    callLogs: recentCallLogs.map((log) => ({
      id: log.id,
      orderName: log.orderName,
      phone: log.phone,
      outcome: log.outcome,
      notes: log.notes,
      createdAt: log.createdAt.toISOString(),
    })),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");

  if (intent === "log-call") {
    const orderId = String(form.get("orderId") ?? "");
    const orderName = String(form.get("orderName") ?? "");
    const phone = normalizePhone(String(form.get("phone") ?? ""));
    const outcomeRaw = String(form.get("outcome") ?? "attempted");
    const outcome = isValidCallOutcome(outcomeRaw) ? outcomeRaw : "attempted";
    const notes = String(form.get("notes") ?? "").trim();

    if (!orderId || !phone) {
      return redirect("/app/orders?error=1");
    }

    await db.callLog.create({
      data: { shop, orderId, orderName, phone, outcome, notes },
    });
    return redirect("/app/orders?logged=1");
  }

  if (intent === "update-call") {
    const callId = String(form.get("callId") ?? "");
    const outcomeRaw = String(form.get("outcome") ?? "");
    const notes = String(form.get("notes") ?? "").trim();
    const entry = await db.callLog.findFirst({
      where: { id: callId, shop },
    });
    if (!entry || !isValidCallOutcome(outcomeRaw)) {
      return redirect("/app/orders?error=1");
    }
    await db.callLog.update({
      where: { id: entry.id },
      data: { outcome: outcomeRaw, notes },
    });
    return redirect("/app/orders?updated=1");
  }

  return redirect("/app/orders?error=1");
};

function LogCallForm({
  orderId,
  orderName,
  phone,
}: {
  orderId: string;
  orderName: string;
  phone: string;
}) {
  const [outcome, setOutcome] = useState("attempted");
  const [notes, setNotes] = useState("");
  const navigation = useNavigation();
  const submitting =
    navigation.state === "submitting" &&
    String(navigation.formData?.get("orderId") ?? "") === orderId;

  return (
    <Form method="post">
      <input type="hidden" name="intent" value="log-call" />
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="orderName" value={orderName} />
      <input type="hidden" name="phone" value={phone} />
      <InlineStack gap="200" blockAlign="end">
        <Select
          label="Call outcome"
          labelHidden
          name="outcome"
          options={OUTCOME_OPTIONS}
          value={outcome}
          onChange={setOutcome}
        />
        <TextField
          label="Note"
          labelHidden
          name="notes"
          value={notes}
          onChange={setNotes}
          placeholder="Short note (optional)"
          autoComplete="off"
        />
        <Button submit size="slim" loading={submitting}>
          Log call attempt
        </Button>
      </InlineStack>
    </Form>
  );
}

function CallLogRow({
  log,
}: {
  log: {
    id: string;
    orderName: string;
    phone: string;
    outcome: string;
    notes: string;
    createdAt: string;
  };
}) {
  const [outcome, setOutcome] = useState(log.outcome);
  const [notes, setNotes] = useState(log.notes);
  const navigation = useNavigation();
  const submitting =
    navigation.state === "submitting" &&
    String(navigation.formData?.get("callId") ?? "") === log.id;

  return (
    <BlockStack gap="200">
      <Text as="p" variant="bodyMd">
        {log.orderName || "Order"} — {log.phone} —{" "}
        <Badge>{outcomeLabel(log.outcome)}</Badge> —{" "}
        {new Date(log.createdAt).toLocaleString()}
        {log.notes ? ` — “${log.notes}”` : ""}
      </Text>
      <Form method="post">
        <input type="hidden" name="intent" value="update-call" />
        <input type="hidden" name="callId" value={log.id} />
        <InlineStack gap="200" blockAlign="end">
          <Select
            label="Outcome"
            labelHidden
            name="outcome"
            options={OUTCOME_OPTIONS}
            value={outcome}
            onChange={setOutcome}
          />
          <TextField
            label="Note"
            labelHidden
            name="notes"
            value={notes}
            onChange={setNotes}
            placeholder="Note"
            autoComplete="off"
          />
          <Button submit size="slim" loading={submitting}>
            Update
          </Button>
        </InlineStack>
      </Form>
    </BlockStack>
  );
}

export default function OrdersPage() {
  const data = useLoaderData<typeof loader>();

  return (
    <Page>
      <TitleBar title="Orders & COD calls" />
      <Layout>
        <Layout.Section>
          <BlockStack gap="500">
            {data.logged ? (
              <Banner tone="success">Call attempt logged.</Banner>
            ) : null}
            {data.updated ? (
              <Banner tone="success">Call log updated.</Banner>
            ) : null}
            {data.actionError ? (
              <Banner tone="critical">
                That action could not be completed. Please try again.
              </Banner>
            ) : null}

            <Banner tone="info">
              How this works: this app does not place calls itself. “Call
              customer” opens your phone or softphone dialer with the
              customer&apos;s number
              {data.callerNumber
                ? ` — call from your business number ${data.callerNumber} so the customer recognises you.`
                : " — set your business caller number in WhatsApp settings so customers recognise your number."}{" "}
              The app can see which customers it has messaged on WhatsApp,
              not who replied — so if a COD customer has not replied to
              you, call them before the parcel ships and log the outcome
              here.
            </Banner>

            <Card>
              <BlockStack gap="300">
                <Text as="h2" variant="headingMd">
                  Recent orders
                </Text>
                {data.ordersError ? (
                  <Text as="p" variant="bodyMd">
                    Orders could not be loaded from Shopify right now.
                    Please reload the page in a moment.
                  </Text>
                ) : data.orders.length === 0 ? (
                  <Text as="p" variant="bodyMd">
                    No orders yet. New orders will appear here.
                  </Text>
                ) : (
                  <List>
                    {data.orders.map((o) => (
                      <List.Item key={o.id}>
                        <BlockStack gap="200">
                          <Text as="p" variant="bodyMd">
                            <strong>{o.name}</strong> — {o.customerName}
                            {o.total ? ` — ${o.total}` : ""} —{" "}
                            {new Date(o.createdAt).toLocaleString()}{" "}
                            <Badge>{o.financialStatus || "—"}</Badge>{" "}
                            {o.cod ? (
                              <Badge tone="attention">Cash on Delivery</Badge>
                            ) : null}{" "}
                            {!o.hasWhatsappMessage && o.phone ? (
                              <Badge tone="info">
                                No WhatsApp message logged
                              </Badge>
                            ) : null}
                            {o.latestCall ? (
                              <>
                                {" "}
                                <Badge tone="success">
                                  {`Last call: ${outcomeLabel(o.latestCall.outcome)}`}
                                </Badge>
                              </>
                            ) : null}
                          </Text>
                          {o.gateways ? (
                            <Text as="p" variant="bodySm" tone="subdued">
                              Payment: {o.gateways}
                            </Text>
                          ) : null}
                          {o.phone ? (
                            o.needsCall ? (
                              <BlockStack gap="200">
                                <InlineStack gap="200">
                                  <Button
                                    url={`tel:+${o.phone}`}
                                    size="slim"
                                    variant="primary"
                                  >
                                    Call customer ({o.phone})
                                  </Button>
                                  <Link
                                    url={`https://wa.me/${o.phone}`}
                                    target="_blank"
                                    removeUnderline
                                  >
                                    Open WhatsApp chat
                                  </Link>
                                </InlineStack>
                                <LogCallForm
                                  orderId={o.id}
                                  orderName={o.name}
                                  phone={o.phone}
                                />
                              </BlockStack>
                            ) : (
                              <Text as="p" variant="bodySm" tone="subdued">
                                Phone: {o.phone} — WhatsApp message already
                                logged for this number.
                              </Text>
                            )
                          ) : (
                            <Text as="p" variant="bodySm" tone="subdued">
                              No customer phone number on this order.
                            </Text>
                          )}
                        </BlockStack>
                      </List.Item>
                    ))}
                  </List>
                )}
              </BlockStack>
            </Card>

            <Card>
              <BlockStack gap="300">
                <Text as="h2" variant="headingMd">
                  Call log
                </Text>
                {data.callLogs.length === 0 ? (
                  <Text as="p" variant="bodyMd">
                    No calls logged yet. When you call a customer from the
                    list above, log the attempt and its outcome here.
                  </Text>
                ) : (
                  <BlockStack gap="400">
                    {data.callLogs.map((log) => (
                      <CallLogRow key={log.id} log={log} />
                    ))}
                  </BlockStack>
                )}
              </BlockStack>
            </Card>
          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
