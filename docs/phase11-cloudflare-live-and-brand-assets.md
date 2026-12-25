# Phase 11 — Cloudflare live deployment, owner access status, and supplied asset integration

Date: 25 December 2026

## Release snapshot

- The storefront is deployed to the client's Cloudflare Workers account at https://avelia-bloom.aveliabloom-official.workers.dev/.
- The owner opened the exact Worker URL and confirmed that the site loaded. The owner also confirmed that the storefront deployment was successful.
- This is a successful workers.dev deployment and smoke check. The custom domain `aveliabloom.com` has not been connected or cut over; keep the Vercel project available as rollback until domain/DNS and end-to-end acceptance are complete.
- The Supabase project was transferred to the client's account. The owner Auth user was created/registered and its real Auth UUID was inserted into `public.store_admins` with the `owner` role, as confirmed by the owner.
- The admin magic-link flow is NOT yet verified. The owner reported that the first link immediately appeared invalid/expired and later requests were rate-limited with “Supabase temporarily rate-limited sign-in emails. Wait at least 60 seconds...”. The issue was deferred; do not mark owner sign-in or admin workspace access complete.
- SMTP/domain-based custom email delivery is explicitly deferred. Keep Supabase's existing email template and default mail path unchanged for now; no SMTP credentials or custom template work is assumed.

## Supplied asset integration

The owner uploaded the three original JPEG assets to GitHub `main`. Their source files were not cropped, recoloured, redrawn or recompressed.

| Asset | Repository path | Intended use |
| --- | --- | --- |
| Avelia Bloom wordmark (1600×385 source) | `public/avelia-bloom-wordmark.jpg` | Live header and footer |
| Tall homepage concept | `docs/design-references/homepage-concept-01.jpg` | Documentation/reference only |
| Wide homepage concept | `docs/design-references/homepage-concept-02.jpg` | Documentation/reference only |

Implementation:
- `components/site-header.tsx` now uses the supplied wordmark through Next Image with intrinsic 320×77 ratio, responsive `sizes`, and priority loading. Commit [efdfa80](https://github.com/rahul-dev-web/Avelia-Bloom/commit/efdfa80ae56f60a9749df0cf90b61cbba6b81f80).
- `components/site-footer.tsx` now uses the same wordmark as a home link. Commit [4a5bdd7](https://github.com/rahul-dev-web/Avelia-Bloom/commit/4a5bdd771c4db19625ae6cc413d52481596453da).
- `app/globals.css` includes responsive footer wordmark sizing. Commit [95e2353](https://github.com/rahul-dev-web/Avelia-Bloom/commit/95e2353bf9e500a072deb8c6ee0e692b3b2e2f60).
- Asset-use guidance is in `docs/design-references/README.md`. Commit [1639556](https://github.com/rahul-dev-web/Avelia-Bloom/commit/1639556b727cfb00eadbc8b3ce55544b62c35dff).
- The existing homepage layout, copy, typography, colours and illustrations were not replaced. The full-page concepts remain references, not flattened backgrounds or product catalogue photos. One concept contains a brand-spelling rendering error; the written spelling AVELIA BLOOM remains authoritative.
- The previous `public/avelia-bloom-logo.webp` remains in the repository as a fallback until the new logo has been visually checked across production devices.

## Verification

- GitHub Actions Avelia Bloom CI passed on commit `1639556b727cfb00eadbc8b3ce55544b62c35dff`: https://github.com/rahul-dev-web/Avelia-Bloom/actions/runs/51731358141
- Cloudflare Next.js compatibility workflow passed on the same commit: https://github.com/rahul-dev-web/Avelia-Bloom/actions/runs/51731358168
- Owner confirmed the deployed Cloudflare site opened after deployment. The GitHub workflow pass does not itself prove Cloudflare runtime behavior for every route.
- No automated or human end-to-end acceptance is claimed for admin login, checkout, payment, private storage, invoice, shipping, WhatsApp or AI support.

## Current phase/status register

| Area | Status | Notes |
| --- | --- | --- |
| Dedicated GitHub repository and main-branch CI | Complete | Latest asset commit CI passed |
| Supabase schema/migrations | Complete structurally | 18 migrations applied; 29 public tables with RLS; no production catalogue or order data |
| Supabase project transfer | Complete per owner confirmation | Client account now owns the project |
| Owner Auth account + owner role row | Provisioned per owner confirmation | Exact UUID inserted into `store_admins` |
| Owner magic-link login/admin access | Blocked/deferred | Invalid/expired link and Supabase email rate-limit issue; not verified |
| Cloudflare workers.dev storefront | Deployed and owner-opened | https://avelia-bloom.aveliabloom-official.workers.dev/ |
| Supplied wordmark in header/footer | Implemented in GitHub | Production visual check was confirmed by owner |
| Homepage concept screenshots | Filed as references | Not used as live images |
| Cloudflare environment/secret audit | Pending | Verify every required binding against actual Worker |
| Custom domain/DNS cutover | Pending | Preserve mail DNS records; retain Vercel rollback |
| Products, variants, SKU, price, stock and media | Pending owner data | No saleable catalogue records seeded |
| UPI profile and QR | Pending owner data | Do not activate sample values |
| Shipping settings/PINs/Delhivery UAT | Pending owner inputs | Credentials and pickup configuration required |
| WhatsApp API/templates/webhook | Pending owner inputs | WABA/sender and approved templates required |
| AI support enablement | Disabled/pending | Shared secret and endpoint verification required |
| Customisation intake | Disabled by default | Privacy notice and rate-limit secrets/owner approval required |
| Legal policy approval | Pending | Privacy, terms, shipping, return/refund, cancellation, customisation consent |
| Full QA and launch acceptance | Pending | Desktop/mobile, accessibility, auth, checkout, payment, order and provider flows |

## Next work — ordered execution plan

### A. Resolve owner login without changing email templates
1. Check Supabase Auth Users for the exact owner email and confirm the account is not duplicated or disabled.
2. Verify Authentication → URL Configuration: Site URL is the Cloudflare storefront URL for the current phase, and allowed redirect URLs include `https://avelia-bloom.aveliabloom-official.workers.dev/auth/callback`. Keep the Vercel callback temporarily if rollback is still required.
3. Inspect Auth logs and the exact response from the sign-in request. Do not repeatedly request links while the provider is rate-limiting.
4. Use the existing Supabase default email path for now. Do not edit email templates or configure SMTP; revisit custom SMTP only after the business owns a domain and chooses a mail provider.
5. Verify that a valid session reaches `/admin` and the `store_admins` owner role is enforced. Test a non-admin separately.

### B. Cloudflare production configuration audit
- Verify the storefront Worker has the correct Supabase URL and publishable key plus server-only `SUPABASE_SECRET_KEY`.
- Verify secret bindings are set as Worker secrets, not plain text or `NEXT_PUBLIC_*`.
- Verify the support AI URL/secret and `SUPPORT_AI_ENABLED=false` until its dedicated Worker secret and route are tested.
- Verify the notification dispatcher Worker has `AVELIA_SITE_URL` and secret `CRON_SECRET`, matching the storefront dispatch secret; confirm the five-minute cron trigger exists.
- Verify the deployed GitHub commit and worker deployment version. Do not infer a binding's presence from a passing build.

### C. Activate the store with real owner data
- Add approved product names, descriptions, colour/design mapping, variants, unique SKUs, prices in paise, stock and original product photos.
- Upload product media to the correct storage bucket and verify image URLs/permissions.
- Configure the verified UPI payee, UPI ID and QR.
- Configure serviceable PIN codes, shipping rates, package dimensions/weight and pickup location.
- Do not publish products or enable checkout until all required fields are approved and the server-side secret is confirmed.

### D. Provider integrations and legal approval
- Delhivery: client account, staging token, pickup details, webhook secret, serviceability and staging UAT before production token.
- WhatsApp: Meta Business Portfolio/WABA, business sender, long-lived token, app/webhook secrets and approved Utility templates.
- Customisation: approved privacy notice, retention policy, rate-limit secret and explicit enablement.
- AI support: provision matching Worker/storefront shared secrets, verify authenticated and unauthenticated paths, then decide whether to enable.
- Approve privacy, terms, shipping, return/refund, cancellation, customisation and receipt/tax wording.

### E. Final acceptance and domain cutover
- Test admin login, non-admin denial, catalogue CRUD, inventory, cart, checkout idempotency, UPI verification, invoice receipt, shipment creation/tracking, WhatsApp outbox and private file access.
- Run desktop/mobile responsive, keyboard and accessibility checks.
- Confirm domain registrar ownership and import/compare DNS. Preserve MX, SPF, DKIM and DMARC records before changing nameservers.
- Connect `aveliabloom.com` to Cloudflare only after the candidate passes acceptance. Keep Vercel ready for rollback until the Cloudflare custom-domain site is stable.

## Explicitly deferred decisions

- Custom SMTP and email template redesign: deferred until the business has a domain and mail provider.
- GST tax invoice: not approved; current Phase 6 output is a non-GST payment receipt until legal/accountant review.
- Customer accounts, reviews, promotions/free-shipping threshold and newsletter: do not activate without owner requirements and approved provider/legal copy.
- AI support and customisation intake: remain disabled until secrets, policy and UAT gates pass.

## Release decision

The Cloudflare workers.dev storefront is deployed and has been opened by the owner, and the supplied wordmark is integrated in the header/footer with CI passing. The project is **not yet ready for public ecommerce launch** because owner login is unverified, required store data and payment/shipping/provider configuration are incomplete, custom-domain DNS cutover and full transactional QA remain pending.
