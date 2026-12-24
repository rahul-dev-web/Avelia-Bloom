# Phase 8 — WhatsApp transactional notifications

## Implemented

- Checkout has an unchecked, explicit opt-in for order, payment and dispatch updates only. A false checkbox creates no consent row and no notification outbox event.
- Checkout order creation and consent recording run within the same database transaction by extending create_checkout_order with p_whatsapp_opt_in.
- Consent is stored per order and current phone preference is stored in E.164 format. A STOP/UNSUBSCRIBE/CANCEL/END/QUIT reply revokes all active order consents for that number and suppresses queued/processing notifications.
- Order received, payment verified and shipment-dispatch events create deduplicated outbox rows only when that order has active consent.
- Templates are submitted as UTILITY templates through the Meta Graph API, then their approval status is synced from Meta. Only approved UTILITY templates can be enabled for an event.
- Worker claims rows using FOR UPDATE SKIP LOCKED, deduplicates by database unique key, applies bounded retry/backoff to rate-limit responses and writes sent/delivered/read/failed provider events. Ambiguous timeouts and expired worker claims are failed for manual reconciliation rather than auto-resubmitted, to avoid duplicate WhatsApp sends.
- Checkout, payment approval and carrier event paths attempt immediate dispatch; admins can process the queue or retry failed items. A CRON_SECRET-protected endpoint is available for an external scheduler.
- Webhook GET verification and POST X-Hub-Signature-256 validation are implemented. Webhook processing records provider status and handles opt-out keywords without storing inbound message bodies.

## Required owner setup

Add WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_BUSINESS_ACCOUNT_ID, WHATSAPP_APP_SECRET, WHATSAPP_VERIFY_TOKEN and optionally CRON_SECRET. The app uses Meta Graph API v27.0 by default. Verify the sender number and business account, subscribe the app to WhatsApp webhook fields (including messages), set the webhook callback URL and verify token, then sync actual template status. No fake approved template records are seeded.

Templates submitted by this app use three fixed English UTILITY bodies. Meta may approve, reject or recategorise them. Dispatch remains blocked until Meta reports APPROVED and UTILITY and an admin explicitly enables the mapping. The Meta app needs the appropriate WhatsApp Business Management/Messaging permissions.

## Not yet verifiable

No real WABA, sender number, access token, App Secret, verification token or approved template is configured in the project environment. No real customer message, delivery receipt, read receipt or STOP message has been tested. Configure Meta and perform a controlled test with a consenting test number before production.
