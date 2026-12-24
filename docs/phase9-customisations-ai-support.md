# Phase 9 — Customisation intake and AI support

Date: 24 December 2026

## Delivered
- Replaced the local-only customisation preview with a structured, consent-gated enquiry flow and a server endpoint.
- Added private Supabase storage for customisation requests, admin-only RLS, a service-role submission RPC, pseudonymised source identifiers and a five-request/15-minute database throttle.
- Added a private 3 MB reference-file bucket, but uploads remain off until the owner approves the file-handling notice and workflow.
- Added an authenticated Customisations Desk for request review, owner-entered quotes, lead times and status updates. Admin updates are validated and audited atomically.
- Added a non-persistent general-support chat UI and same-origin API proxy. It rejects common personal/payment identifiers and does not store transcripts.
- Added a separate Cloudflare Workers AI service using Granite 4.0 H Micro. It is restricted to known Avelia facts and has no database/order/payment access.

## Activation gates
Customisation intake remains disabled until the owner approves the privacy notice, the server-only Supabase secret is set, the rate-limit HMAC secret is configured, the approved privacy notice version is set, and the owner explicitly enables CUSTOMISATION_INTAKE_ENABLED.

Support AI remains disabled in Vercel until the Cloudflare Worker shared secret is provisioned, endpoint authentication is tested and SUPPORT_AI_ENABLED is intentionally enabled.

## Not delivered
Customer file uploads, quote notifications, automatic quote calculations, AI-generated production designs, and live order/payment/shipping/refund lookups.
