# Phase 7 — Delhivery shipment and tracking

## Implemented
- Owner-managed pickup, seller/return address, origin PIN, environment and package dimensions are stored in a protected singleton configuration row.
- Separate staging and production Delhivery tokens are server-only environment variables; credentials are never stored in database rows or browser code.
- Explicit admin manifestation is restricted to paid and payment-verified orders. Destination prepaid-serviceability is checked with Delhivery before creating the shipment.
- PostgreSQL enforces one outbound shipment per order. Ambiguous provider outcomes become unknown and must be reconciled with Delhivery before another attempt.
- AWB, normalised events and private PDF labels are stored. Tracking refresh and bearer-protected Scan Push use the same event normaliser and a hash-based dedupe key.
- Secure order-token RPC includes AWB, a carrier tracking link and event timeline only; it excludes customer name, phone, email, address, UTR and files.
- Admin actions cover shipment creation, tracking refresh, cancellation before dispatch and signed private-label download.

## Owner setup required
Add DELHIVERY_STAGING_API_TOKEN and DELHIVERY_PRODUCTION_API_TOKEN only for the environments actually approved, plus DELHIVERY_WEBHOOK_SECRET and SUPABASE_SECRET_KEY. Save the exact registered pickup location name, verified origin and seller/return details, and measured packed weight/dimensions. Test staging first. Enable production only after a paid controlled UAT.

Configure the provider's Scan Push webhook to call /api/webhooks/delhivery with Authorization: Bearer <DELHIVERY_WEBHOOK_SECRET>. Deploying the endpoint does not activate provider-side webhook delivery.

## Not yet verifiable
No live token, pickup warehouse, approved sender configuration, paid test order or provider-side webhook activation is present. Therefore no real AWB, shipment handoff, carrier scan, cancellation or label was generated. Staging UAT and live-account activation remain required.
