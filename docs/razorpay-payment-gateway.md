# Avelia Bloom — Razorpay activation

## Active payment flow

1. Avelia creates the customer order in Supabase using server-calculated prices, tax and shipping.
2. The server creates a Razorpay Order with that authoritative total in INR paise.
3. Razorpay Standard Checkout opens in the browser using the public Key ID and the provider Order ID.
4. On success, the server verifies the Checkout HMAC signature using the stored provider Order ID, fetches the payment from Razorpay and checks the amount, currency, order reference and `captured` status.
5. Razorpay webhooks provide the independent server-to-server confirmation path. The webhook handler verifies the HMAC against the raw request body, fetches captured payments from Razorpay, deduplicates delivery events and calls an atomic Supabase settlement function.
6. Supabase reconciles the amount/currency, revalidates inventory and marks the order paid in the same transaction. Exceptional duplicate successes or insufficient stock are held for owner review.

An authorised-but-not-captured payment is not treated as paid and the customer is told not to pay again while capture is pending.

## Obtain credentials

1. Sign in to the merchant's Razorpay Dashboard.
2. Open **Account & Settings → API Keys**.
3. In Test Mode, generate a key pair and copy the **Key ID** and **Key Secret**.
4. Open **Account & Settings → Webhooks** and create a webhook using the final HTTPS storefront endpoint:
   - Current Cloudflare Worker URL: `https://avelia-bloom.aveliabloom-official.workers.dev/api/webhooks/razorpay`
   - After attaching the final customer domain, change this to `https://<final-store-domain>/api/webhooks/razorpay`.
5. Set a strong webhook secret in Razorpay's webhook setup and save the exact same value as `RAZORPAY_WEBHOOK_SECRET`.
6. Subscribe to **payment.captured** and **payment.failed**. Save the webhook configuration.

## Add secrets to Cloudflare

In Cloudflare Dashboard:

1. Open **Workers & Pages → Workers → avelia-bloom**.
2. Open **Settings → Variables and Secrets**.
3. Add these as **Secret**, not plain text:
   - `RAZORPAY_KEY_ID`
   - `RAZORPAY_KEY_SECRET`
   - `RAZORPAY_WEBHOOK_SECRET`
4. Save the secrets. The repository's `cloudflare.config.ts` now declares the runtime secret bindings; the connected GitHub Workers Build uses the existing `main` branch connection.

Do not paste secret values into GitHub source, Notion, a public variable, or this chat.

## Test before going live

- Keep the Test Mode Key ID (prefix `rzp_test_`) and Key Secret during sandbox testing.
- Run a low-value test order and verify the callback, signature, provider payment record, `payment.captured` webhook, order paid state and stock settlement.
- Test failed, dismissed, delayed callback, duplicate webhook, authorised-but-not-captured, wrong amount/currency and stock-reconciliation cases.
- Check the Razorpay Dashboard shows the payment as **Captured**, not merely **Authorised**.
- Only after UAT, swap to the merchant's Live Mode Key ID/Secret (prefix `rzp_live_`) and ensure the webhook endpoint is configured for Live Mode too. Do not assume test credentials can process live transactions.

## Legacy Cashfree records

The Cashfree runtime API routes and browser component have been removed. Previous Cashfree migrations, database columns, settlement function and event table remain in Supabase and the repository migration history for audit/rollback compatibility. They are not used by the active checkout.
