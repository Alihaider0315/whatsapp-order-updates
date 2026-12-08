# WhatsApp Order Updates & Chat

A Shopify app (Remix + Polaris + Prisma, built on Shopify's official Remix
app template) that sends **order confirmation, shipping and abandoned-cart
messages on WhatsApp**, and adds a **floating WhatsApp chat button** to the
storefront.

Built for the markets where WhatsApp *is* customer support — **Pakistan, the
UAE/Gulf and India** — where customers rarely read email but reply on
WhatsApp within minutes.

## Features (MVP)

- **Settings page** (`/app/whatsapp-settings`, Polaris form, saved per shop
  in Prisma — `WhatsappSettings` model):
  - Enable/disable updates, merchant WhatsApp Business number (international
    format, digits only)
  - Editable message templates for order-confirmed, shipped and
    abandoned-cart messages, with placeholders: `{{customer_name}}`,
    `{{order_name}}`, `{{shop_name}}`, `{{total_price}}`, `{{tracking_url}}`,
    `{{checkout_url}}`
  - Chat-button enable + button text
  - On save, the number and button text are also written to shop metafields
    (`whatsapp_order_updates.phone_number` / `.chat_button_text`) so the
    theme extension can read them on the storefront
- **Webhooks** (registered in `shopify.app.toml`):
  - `orders/create` → order-confirmation message
  - `fulfillments/create` → shipping message
  - `checkouts/create` → abandoned-cart recovery message (see limits below)
  - Every attempt is logged in `WhatsappMessageLog` and shown on the app
    home page, including its wa.me link. A message whose Cloud API send
    failed shows a **Retry** button that re-sends the exact stored message;
    the new attempt is logged as its own entry.
- **No paid provider required.** Two delivery modes, chosen by environment:
  1. *Default (free, manual):* no token set → the message is rendered, a
     `https://wa.me/<customer>?text=...` link is built and logged as
     `prepared`; the merchant opens it and sends from their own WhatsApp
     Business app.
  2. *Automatic (free Meta tier):* set `WHATSAPP_API_TOKEN` and
     `WHATSAPP_PHONE_NUMBER_ID` (see `.env.example`) → messages are POSTed
     to Meta's WhatsApp Cloud API. A Twilio sender can be added later
     behind `sendWhatsappMessage()` in `app/whatsapp.server.ts` (env-based)
     without touching the rest of the app.
- **COD call fallback** (`/app/orders`, nav: “Orders & COD calls”):
  recent orders from the Admin API with payment/financial status; orders
  paid by Cash on Delivery (detected from `paymentGatewayNames`) and
  orders whose customer number has no WhatsApp message logged yet get a
  **Call customer** click-to-call (`tel:`) action plus a **Log call
  attempt** form (outcome: Attempted / Reached / No answer / Confirmed /
  Cancelled, plus a free-text note), stored per shop in the `CallLog`
  model and editable from the call-log list on the same page. The
  merchant's own calling number is the **Business caller number** setting
  on the Settings page. The app does **not** place calls itself — the
  `tel:` link opens the merchant's phone/softphone; in-app VoIP would
  need the merchant's own voice-provider account (Dial/Twilio-style) and
  is a future step.
- **Theme app extension** (`extensions/whatsapp-chat-button`): an app embed
  block rendering a floating WhatsApp button linking to
  `https://wa.me/<merchant number>?text=<prefilled>`. The number comes from
  the block setting in the theme editor, falling back to the shop metafield
  written by the Settings page.

## Setup

Requirements: Node 20.19+ / 22.12+, a **free Shopify Partner account**
(https://partners.shopify.com) and a development store.

> **Which Shopify CLI?** The real app-development CLI is the npm package
> `@shopify/cli`. The `shopify` binary at `/opt/hatch/bin/shopify` on the
> build machine is Shopify's *merchant MCP* connector — it is **not** the
> dev CLI and cannot scaffold/dev/deploy apps. Always use `npx` below.

```bash
npm install
npx @shopify/cli@latest app config link   # link to your Partner app; fills client_id + .env
npx prisma migrate deploy                 # creates Session + WhatsappSettings + WhatsappMessageLog tables
npx @shopify/cli@latest app dev           # run locally against a dev store
```

Then in the app: **WhatsApp settings** → enter your WhatsApp Business
number → save. In the theme editor: **App embeds** → enable
“WhatsApp chat button”.

Optional automatic sending: copy `.env.example` values into `.env` and set
`WHATSAPP_API_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID` from Meta's WhatsApp
Manager (free Cloud API tier).

## Known MVP limits

- `checkouts/create` fires when a checkout is *created*, not abandoned, and
  there is no job queue yet — abandoned-cart messages are prepared
  immediately. Before real use: delay sending (~1 hour, queue/cron), skip
  checkouts that converted, and honour marketing consent / opt-out.
- Cloud API free-form text only works inside WhatsApp's 24-hour customer
  service window; outside it, Meta requires pre-approved template messages.
  Register the three templates in WhatsApp Manager before launch.
- `fulfillments/create` payloads do not reliably include the customer
  phone; when absent the message is logged as `skipped`. A fuller version
  should look up the order via the Admin API with an offline session.
- SQLite via Prisma is the template default — move to Postgres before
  production hosting.
- COD call fallback is click-to-call only: the app cannot see who
  replied on WhatsApp (wa.me / free-form Cloud API messages carry no
  reply tracking), so “no WhatsApp message logged” means *this app* has
  not messaged that number — the merchant decides who actually needs a
  call. COD detection is a name match on the order's payment gateway
  names (“COD” / “Cash on Delivery”), so a manual gateway renamed to
  something else will not be flagged.

## App Store next steps

1. Create the Partner app, link it (`app config link`), set the app name,
   icon and listing copy.
2. Implement the three mandatory compliance webhooks (commented stubs in
   `shopify.app.toml`): `customers/data_request`, `customers/redact`,
   `shop/redact`.
3. Register/approve the WhatsApp message templates in Meta WhatsApp
   Manager; add the delayed abandoned-cart queue + consent check.
4. Host the app (any Node host; paid hosting is the merchant's/owner's
   choice — none is bundled), set `SHOPIFY_APP_URL`, run
   `npx @shopify/cli@latest app deploy`.
5. Test on a development store (order, fulfilment, checkout, chat button),
   then submit for App Store review.

## Stack

Remix · Shopify App Bridge / Polaris · Prisma (SQLite dev) · Shopify
webhooks · Theme app extension (Liquid) · WhatsApp Cloud API / wa.me links

---

## Built by Ali Haider

Senior Full Stack Developer & WordPress expert from Karachi — founder of [Digitrix](https://digitrix.net) and [ToolsVato](https://toolsvato.com). 48+ live projects (24 WordPress/Shopify + 24 JavaScript/MERN), 7 free Shopify apps.

Hire me / see the full portfolio: [alihaiderdev.netlify.app](https://alihaiderdev.netlify.app/?utm_source=github&utm_medium=referral)
