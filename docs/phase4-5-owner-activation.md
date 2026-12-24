# Phase 4–5 owner activation checklist

This document contains the last owner-controlled steps before the implemented Phase 4/5 backend can accept real orders. Do not paste any secret key, password, QR image or customer PII into GitHub or chat.

## 1. Configure the server-only Supabase key

The publishable project URL and publishable key are already configured in the Vercel project for Production and Preview. The server-only secret key is intentionally not configured yet.

1. In Supabase Dashboard, open Avelia-Bloom → Project Settings → API Keys.
2. Copy/create a project Secret key (new sb_secret_… key is preferred).
3. In Vercel → avelia-bloom → Settings → Environment Variables, add:
   - Name: SUPABASE_SECRET_KEY
   - Value: the Secret key from Supabase
   - Targets: Production and Preview
   - Mark it encrypted/sensitive in Vercel.
4. Redeploy the latest main commit after saving the variable.

Do not rename it to NEXT_PUBLIC_SUPABASE_SECRET_KEY. The application uses SUPABASE_SECRET_KEY only inside lib/supabase/service.ts, which imports server-only. Without this key, checkout, payment-reference submission, private proof upload and public token-status lookup return a safe unavailable response; they do not create orders.

## 2. Provision the first owner account

No Supabase Auth users or store_admins rows exist yet. The application intentionally has no public signup or self-promotion.

1. In Supabase Dashboard → Authentication → Users, add the owner's email account manually and mark it verified according to the workspace's normal process.
2. Copy that exact Auth user UUID.
3. In Supabase SQL Editor, execute this statement after replacing the placeholder with the exact UUID:

    insert into public.store_admins (user_id, role)
    values ('<OWNER_AUTH_USER_UUID>'::uuid, 'owner')
    on conflict (user_id) do update set role = 'owner';

4. In Authentication → URL Configuration, set the Site URL to the current Vercel hostname. Add the exact callback URL https://avelia-bloom.vercel.app/auth/callback to allowed redirect URLs. Repeat for the final custom domain when it is connected.
5. Open /admin/login, enter the provisioned email and use the magic link. Non-admin accounts are signed out and denied even when authentication itself succeeds.

Never create an admin role from user_metadata, browser state or a public form.

## 3. Add approved products and stock

Use /admin/products to create a product as a draft. Add only owner-approved product name, slug, description, design/colour, unique SKU, approved price in paise, media and collection placement. Use the private admin workspace to upload images to the product-media bucket.

Use /admin/inventory to set opening stock with a reason. Every adjustment is written through a database RPC and creates an inventory movement and admin audit record. Product publication is a separate explicit action. Do not publish a draft with missing prices, media or inventory decisions.

The four collection rows exist. No product/variant records have been seeded. The Beige Mood shade classification and customisation offer/pricing still need owner approval.

## 4. Configure real shipping and UPI values

Use /admin/settings only after the owner has independently verified the values.

- Add six-digit PIN rules only after confirming serviceability and shipping fee with the chosen carrier/fulfilment process. No PIN rules exist now. Missing/inactive rules reject checkout.
- Upload the exact UPI QR to the private store-private bucket, enter the verified payee name and UPI ID, and enable the profile only after verifying it in the bank/UPI app. No UPI profile exists now. Checkout rejects requests until a verified profile is active.
- Do not use a sample UPI ID, QR or default shipping rate.

## 5. Confirm release controls

Before real customer use:
- Test sign-in with the real owner account and a separate authenticated non-admin account.
- Confirm anon and non-admin cannot read orders/payments or change product/stock/admin data.
- Place test orders against an explicit test product, serviceable PIN rule and test UPI profile; exercise same-key retry, changed-payload conflict, out-of-stock, rollback, UTR duplicate, rejected payment, proof upload and token expiry/revocation.
- Confirm the bank receipt independently before approving payment. A customer UTR/proof never changes payment to verified by itself.
- Review privacy, retention, customer support and shipping/legal copy; complete device/browser QA before any production announcement.
- Keep checkout disabled until SUPABASE_SECRET_KEY, at least one published approved product, a valid PIN rate, and an enabled verified UPI profile are present.

## Current automation limits

- The checkout rate limit is stored as a hash of the forwarded source address; no raw IP is persisted.
- Product images are public by design. Payment proofs and private store assets are stored in private buckets.
- Public order tracking uses a cryptographically random bearer token; only its SHA-256 hash is stored. The response contains minimal order/payment/shipment status and no name, phone, address, UTR or proof path.
- Server-side totals, current product prices, stock availability and PIN fee are recalculated in the database transaction.
- Database migrations have been applied to the existing eu-west-1 Auto-selected Supabase project. No owner account, real product, UPI data, shipping rule or customer/order data was invented.
