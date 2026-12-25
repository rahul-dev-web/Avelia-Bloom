# Phase 12 — Admin usability, session persistence and product media workflow

Date: 25 December 2026

## What triggered this phase

The owner successfully entered the Admin Products screen but reported two usability defects:
1. Admin header displayed "Backend not connected" despite successful Owner login and live product data requests.
2. The magic link could open in Gmail's in-app browser while the request began in Chrome. The user then found the sign-in did not remain available in the browser they normally used.
3. The Product page appeared to have no image upload control while the catalogue was empty.

## Fixes committed to GitHub main

### 1. Correct admin connection indicator
- The old badge was hard-coded to "Backend not connected".
- It now displays "Database connected" with a clear positive status style.
- This status is shown inside the protected Owner Workspace, which only renders after the protected layout has passed Supabase Auth `getUser()` and the database-backed `store_admins` role lookup.
- Scope note: this confirms the Supabase session and owner-membership lookup succeeded for the request; it is not a blanket health indicator for Delhivery, WhatsApp, invoices, storage writes or every external integration.

### 2. Persist Supabase SSR auth cookies on the callback redirect
- Reworked `app/auth/callback/route.ts` to create the Supabase server client using the incoming request cookies and to write all refreshed session cookies directly to the exact `NextResponse.redirect` that is returned.
- Cache-related response headers supplied by Supabase SSR are retained on that response.
- Owner/admin role lookup remains mandatory; non-admin users are signed out and denied.
- Callback handles both PKCE `code` via `exchangeCodeForSession` and token-hash links via `verifyOtp`.
- If the code exchange reports a missing/invalid PKCE verifier, the user is sent to a clear browser-mismatch message rather than a generic expired-link message.

### 3. Explain same-browser PKCE behavior
- The Admin login screen now tells the owner to open the link in the same device, browser and browser profile where the sign-in request began.
- On Android, if Gmail opens an in-app preview, the owner should choose the Gmail/browser option to open the link in Chrome before completing the sign-in.
- Do not use Incognito, another browser or another Chrome profile for the link.
- This is a protocol constraint of Supabase PKCE: the code verifier is stored locally when sign-in starts and code exchange must happen in that same browser and device. There is no secure way for the application to silently transfer a signed-in browser cookie to a different browser.

### 4. Product image workflow made visible
- The previous Product page only exposed an image upload form after a product draft existed. When the catalogue had zero records, the owner saw no image control.
- `Create product draft` now accepts an optional primary image plus required alt text when an image is supplied. The draft is created first, then the image is stored in the existing `product-media` bucket and its metadata is inserted as the product's Front image.
- The Product page generates and shows previews of the product's existing public media.
- Additional gallery uploads support JPEG, PNG and WebP up to 10 MB; the owner can choose Front, Back, Detail, Lifestyle or Other and optionally associate the image with one specific variant or the whole product.
- Image alt text is captured for accessibility and catalogue quality.
- Failed initial media upload does not silently publish or delete the draft; the page reports the image failure so the owner can retry from that product's gallery section.
- Variant prices are now entered in normal INR rupees (for example `499.00`) rather than paise. Server actions validate up to two decimal places and convert to integer paise before writing to Supabase.

## Commits and verification

- Admin indicator: [81cdf16](https://github.com/rahul-dev-web/Avelia-Bloom/commit/81cdf16abf215df908791ee2f5b6be0d394e910a)
- Badge styling: [a0efd63](https://github.com/rahul-dev-web/Avelia-Bloom/commit/a0efd637c8d1544b342fd6067f9153f3cf4e7303)
- Auth response cookies: [9baf122](https://github.com/rahul-dev-web/Avelia-Bloom/commit/9baf122d48482d7f273d6ed216867ac1dd2f94a3)
- Same-browser guidance: [2359674](https://github.com/rahul-dev-web/Avelia-Bloom/commit/2359674635765739d81568cbbb3e7b5b5262220d)
- Primary photo on draft creation: [67f2b24](https://github.com/rahul-dev-web/Avelia-Bloom/commit/67f2b2457b9a7a5ff32426b51b9492796789fe2f)
- Product gallery/variant attach UI: [ff722e7](https://github.com/rahul-dev-web/Avelia-Bloom/commit/ff722e75b96de04e305fce11e1ae3d9ae8dbaeb5)
- Responsive gallery styling: [8b52b2d](https://github.com/rahul-dev-web/Avelia-Bloom/commit/8b52b2d1f24efa36fdceddf4783e3e0af679a136)
- Callback helper correction: [0175457](https://github.com/rahul-dev-web/Avelia-Bloom/commit/01754578d0e0b8e99251bd5d9a8d23b490cc32e0)
- Rupee input conversion: [35e1f9e](https://github.com/rahul-dev-web/Avelia-Bloom/commit/35e1f9ed21f8133df78d178d171cc7a824bfc0b8)
- Product form switched to INR values: [ab8766a](https://github.com/rahul-dev-web/Avelia-Bloom/commit/ab8766acadcbc150df15182279f0f4ef71be0c1d)
- Decimal validation correction: [914771d](https://github.com/rahul-dev-web/Avelia-Bloom/commit/914771dd066551f05745cae6e0a8c5558202bab9)
- Standard CI passed on final code commit: [CI run](https://github.com/rahul-dev-web/Avelia-Bloom/actions/runs/51738314091).
- Cloudflare compatibility passed on final code commit: [compatibility run](https://github.com/rahul-dev-web/Avelia-Bloom/actions/runs/51738314011).

## Owner's next manual verification

1. In the client-owned Cloudflare dashboard open Workers & Pages → `avelia-bloom` → Deployments and confirm the latest successful deployment includes commit `914771d` or later.
2. Open `/admin/login` in the normal Chrome profile, request one link, then open that email link in the same Chrome profile (Gmail in-app browser: use Open in Chrome first).
3. Reload `/admin/products` and confirm the Owner session remains active.
4. Confirm the top badge reads "Database connected".
5. Create a test draft product with a safe internal/test name and a test image, then confirm preview, gallery upload and variant-specific attachment. Add a test variant with a rupee price such as `499.00` and confirm the storefront displays ₹499 before uploading real saleable products. Do not publish test products to the public catalogue.

## Not included in this phase

- No changes to Supabase email templates, SMTP, domain or Auth quotas.
- No new catalogue records or actual product photographs were invented.
- No automatic payment gateway, automated UPI reconciliation, inventory import, bulk product CSV import or image processing/CDN optimisation was added.
- No production secrets or Supabase schema/migrations changed.
- External integrations (Delhivery, WhatsApp, AI support) retain their existing enablement gates.

## Release caveat

Both GitHub verification workflows pass on the latest main commit. This verifies source/build compatibility, not the live Cloudflare release. The developer's connected Cloudflare integration is not the client's deployment account, so live rollout must be confirmed in the client's Cloudflare deployment list. Do not claim the new UI is live until that deployment includes the latest commit.
