# Phase 13 — GST Tax Invoice foundation and guarded checkout

Date: 25 December 2026

## Scope and release state

This phase adds a configurable GST tax-document and server-side tax-calculation foundation to Avelia Bloom. It is **not yet authorised for live GST invoicing**. The client has not yet provided the GST registration certificate, registration scheme, verified GSTIN/state, CA-confirmed product HSN/GST rates, shipping treatment, reverse-charge status, e-invoice applicability or approved signatory method.

The live configuration remains safe by default:
- There is currently no row in `public.invoice_settings`.
- No GSTIN, HSN, GST rate, cess rate or shipping tax data has been seeded.
- Missing invoice settings resolve to `payment_receipt` for checkout.
- GST modes can be saved only after required seller/CA inputs pass validation.
- Unsupported or unconfirmed compliance scenarios fail closed and do not create an order.

## Document modes

| Mode | Meaning | Current gate |
|---|---|---|
| `payment_receipt` | Existing non-GST payment receipt | Safe default; remains available |
| `tax_invoice` | GST Tax Invoice for Regular Scheme | Requires verified seller GST profile, CA-confirmed product HSN/rates, shipping treatment, reverse-charge confirmation and e-invoice status |
| `bill_of_supply` | Bill of Supply for Composition Scheme | Requires confirmed Composition Scheme and seller GST details; does not collect GST separately |

For Composition Scheme, the PDF displays the prescribed "composition taxable person - not eligible to collect tax on supplies" notice at the top. This wording is based on CGST Rules Rule 5. See [CBIC Rule 5](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/rules/cgst_rules/active/chapter2/rule5_v1.00.html).

## Database changes applied to the live Avelia Supabase project

Six additive migrations are now applied and committed under `supabase/migrations/`:

1. `20261225083837_phase13_gst_tax_invoice_foundation.sql`
   - Seller GST profile fields and registration scheme.
   - Tax-document mode constraint.
   - Product variant HSN, GST rate, cess, price-inclusion mode and UQC.
   - Order and order-item tax amounts and immutable item tax snapshots.
   - Buyer GSTIN, billing address and place-of-supply state-code fields.
   - GST document-number length and indexing constraints.

2. `20261225084429_phase13_gst_checkout_and_invoice_engine.sql`
   - Service-role-only `create_checkout_order_gst` RPC.
   - Server-side price/tax computation, state split, shipping tax and tax snapshots.
   - Financial-year sequence table and GST document numbering.
   - Tax Invoice / Bill of Supply queueing.
   - Guard blocking the legacy checkout RPC whenever GST document mode is selected.

3. `20261225084649_phase13_gst_compliance_confirmations.sql`
   - Explicit reverse-charge applicability and e-invoice/IRN applicability states.

4. `20261225084830_phase13_gst_invoice_seller_snapshots.sql`
   - Seller tax-profile snapshot on each order to preserve historical invoice details if seller settings change later.
   - Invoice queue reads the seller details captured on the order, not the current seller profile.

5. `20261225084944_phase13_gst_block_unsupported_compliance_modes.sql`
   - Tax Invoice checkout is blocked if reverse charge applies (RCM workflow is not implemented), e-invoice/IRN is required (IRP integration is not implemented), or either decision is unconfirmed.

6. `20261225085740_phase13_gst_preserve_default_receipt_checkout.sql`
   - Preserves the existing Receipt-mode checkout when the owner has not yet created an invoice-settings row.
   - GST modes still require a complete seller profile.

All changes are additive. Existing products/orders were not seeded or rewritten, and no client GST values were invented.

## What is implemented in the application

### Owner/Admin

- **Invoices → Seller identity and tax document settings**
  - Document mode: Payment Receipt / GST Tax Invoice / Bill of Supply.
  - Registration scheme: Unconfirmed / Regular / Composition.
  - Seller GSTIN and State Code.
  - GST invoice prefix.
  - Shipping tax treatment, HSN/SAC, GST rate, cess and inclusive/exclusive shipping mode.
  - Reverse-charge applicability and e-invoice/IRN applicability.
  - Existing seller legal name/address/email/phone and auto-issue setting.

- **Products → Variants**
  - HSN code (4/6/8 digit format).
  - GST rate percentage.
  - Cess percentage.
  - Catalogue price treatment: inclusive or exclusive.
  - UQC code.
  - Existing INR price field remains normal rupees; backend stores paise.

### Customer checkout

- Optional buyer GSTIN.
- Separate billing address option; by default billing address equals delivery address.
- Indian State/UT selector with state code.
- Place of supply for the current basic goods flow is taken from the delivery State/UT.
- The browser never submits tax amounts as trusted values; the server/database recomputes them.
- A different billing address is stored separately from the delivery address and included in the checkout idempotency fingerprint.

### Server-side tax logic

- Inclusive price: back-calculates taxable value from gross price and configured rate.
- Exclusive price: adds tax to the entered price.
- Intra-State: splits GST into CGST and SGST.
- Inter-State: calculates IGST.
- Cess is separately computed where the CA-approved product configuration includes it.
- Tax and seller details are snapshotted at order creation so historical documents do not change when product/seller settings later change.
- Free shipping and configured taxable/non-taxable shipping treatment are handled through the same server-side calculation.
- Tax calculations are rounded to paise per line and then aggregated.

Illustrative arithmetic only (not a recommendation of the rate for any Avelia product):
- ₹499 inclusive at 18%: taxable value ₹422.88; local CGST ₹38.06 + SGST ₹38.06; total ₹499.00.
- Same ₹499 inclusive at 18% inter-State: IGST ₹76.12; total ₹499.00.
- ₹499 exclusive at 18%: tax ₹89.82; total ₹588.82.

### PDF generation and numbering

- PDF renderer now supports Payment Receipt, Tax Invoice and Bill of Supply.
- Tax Invoice includes seller GSTIN/state, buyer details/GSTIN if supplied, billing and shipping address, place-of-supply state code, HSN, quantity/UQC, taxable value, CGST/SGST/IGST/cess, shipping detail, total value and amount in words.
- Bill of Supply omits separate tax collection, shows value of supply and carries the Composition Scheme notice at the top.
- GST document number format is `AVB/YY-YY/000001` by financial year; the generated number is limited to 16 characters and uses a database-backed transactional sequence.
- Seller tax details are snapshotted with each GST-mode order.

## Compliance gates and limitations — do not bypass

1. **GSTIN/registration are not independently verified against the GST portal.** The application validates format and state-code consistency only. The client/CA must verify the certificate and registration status.
2. **HSN/SAC and GST/cess rates must come from the client's CA or an authoritative classification review.** Blank HSN/rates block Tax Invoice checkout. No sample HSN/rates are inserted.
3. **Registration mode is unknown.** Do not select Regular or Composition until the GST certificate confirms it.
4. **Reverse charge:** if applicable, checkout is blocked. An RCM workflow is not implemented.
5. **E-invoice/IRN:** if required, checkout is blocked. There is no IRP API integration, IRN generation, signed QR code or IRN cancellation workflow yet.
6. **Authorised signature:** the PDF currently contains an authorised-signatory line, but the application does not yet apply a verified digital signature or a client-approved signature asset. Obtain CA/client approval and implement the required signing method before issuing customer-facing PDFs.
7. **Returns/credit notes/debit notes:** GST credit/debit note workflows, return-to-stock tax adjustments and refund-linked tax amendments are not implemented.
8. **GST returns:** GSTR-1/GSTR-3B preparation/filing and reconciliation are not included.
9. **Place of supply:** the current goods flow uses the delivery State/UT for direct delivery. Special bill-to/ship-to deemed place-of-supply scenarios and other exceptions have not been implemented. Flag these for CA review rather than assuming the delivery state always applies.
10. **Invoice date/timing:** invoice automation is tied to verified payment/order state. Client/CA must confirm the order dispatch/tax-invoice issuance workflow satisfies the applicable time-of-supply and invoice-timing rules for the actual sales process.
11. **Composition mode:** only Bill of Supply is supported; the system does not collect GST separately from customers under this mode.

Relevant official references:
- [CBIC CGST Rules — Rule 5 (Composition Scheme wording)](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/rules/cgst_rules/active/chapter2/rule5_v1.00.html)
- [CBIC CGST Act — Section 12 (time of supply of goods)](https://taxinformation.cbic.gov.in/content-page/explore-act/1000281/1000001)
- [CBIC CGST Rules — Rule 53 (revised invoice / credit-debit note document numbering and signature particulars)](https://taxinformation.cbic.gov.in/content-page/explore-rules/1000144/1000001)
- [CBIC CGST Act — Section 32 (prohibition on unauthorised tax collection)](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter7/section32_v1.00.html)

## Verification completed

- Supabase migration history reports the six Phase 13 migrations applied.
- Service-role permissions: `create_checkout_order_gst` is not executable by `anon` or `authenticated`; it is granted to `service_role` only.
- Default settings audit: no invoice_settings row exists yet; therefore no GST mode is active and no seller GST profile is configured.
- Read-only arithmetic sanity checks were run for inclusive/exclusive prices, local/interstate GST split and cess rounding. These validate formula examples, not a full end-to-end order transaction.
- GitHub CI passed on code commit [10019d5](https://github.com/rahul-dev-web/Avelia-Bloom/commit/10019d526ea7d1038c2c0ca4b966b81e96369e64): [CI run](https://github.com/rahul-dev-web/Avelia-Bloom/actions/runs/51759547470).
- Cloudflare compatibility passed on the same commit: [compatibility run](https://github.com/rahul-dev-web/Avelia-Bloom/actions/runs/51759547525).

## Next steps when the client provides details

1. Obtain the GST registration certificate and CA confirmation of Regular vs Composition scheme.
2. Verify seller GSTIN, legal name, registered address and State Code against the certificate/GST portal.
3. Obtain the client/CA's HSN, rate, cess, UQC and inclusive/exclusive classification per product variant.
4. Confirm shipping/freight tax treatment and shipping HSN/SAC/rate with the CA.
5. Confirm reverse-charge and e-invoice/IRN applicability. If IRN is required, implement/test IRP integration before enabling Tax Invoice.
6. Confirm authorised signatory/signature method and invoice timing.
7. Enter seller and product data in Admin → Invoices / Products.
8. Run internal test orders for local, inter-State, B2B (GSTIN), B2C (no GSTIN), free-shipping, taxable-shipping, and zero-rated/exempt test classifications approved by the CA.
9. Generate and inspect sample PDFs, numbering, rounding, line snapshots and private download authorization.
10. Keep GST mode disabled until CA approves the test invoice pack.

## Release decision

The technical GST foundation and guarded server-side calculation/document pipeline are in place. **This is not yet a live, CA-approved or fully compliant GST invoice service.** Do not issue a GST Tax Invoice or Bill of Supply to customers until the client/CA inputs, authorised signing method, e-invoice/RCM decisions and end-to-end acceptance are complete.


## Certificate supplied on 25 December 2026 — seller profile prefilled (GSTIN not verified)

The user supplied a photo of an amended Form GST REG-06 certificate. The following visible details were read from the image and entered into the live `invoice_settings` row:

| Field | Certificate value | Application state |
|---|---|---|
| Legal name | ALIYA BISHT | Saved |
| Trade name | AVELIA BLOOM | Saved |
| Constitution | Proprietorship | Recorded from certificate |
| Registration type | Regular | Saved |
| State | Uttarakhand | Saved as GST State Code `05` |
| Principal place | GALI NO 07, MEERA NAGAR, VIRBHADRA, RISHIKESH, DISTRICT DEHRADUN, UTTARAKHAND - 249202 | Saved |
| Effective date shown | 10 November 2026 | Read from certificate |
| Certificate issue date | 22 November 2026 | Read from certificate |

**GSTIN was deliberately not entered.** The number visually appears to read `05LJPPB0312C1ZV`, but the last-character Mod-36 checksum for the other 14 characters calculates to `S`, not `V`. The photo may contain a visually misread character; this is not proof that the printed registration number itself is wrong. The QR in the supplied compressed photo could not be decoded. The signature panel in the image visibly says "Signature Not Verified". No claim is made that the certificate or GSTIN was independently authenticated.

The GST Portal's official **Search Taxpayer** page can confirm GSTIN, legal name, trade name, effective date, registration status, taxpayer type, principal place and other registered details without login: [Official GST Portal Search Taxpayer](https://services.gst.gov.in/services/quicklinks/searchtxp). Confirm the correct GSTIN by copying it from the original downloaded certificate or GST Portal, then verify it is Active and that all seller details match.

### Live database state after certificate prefill

- `document_type = payment_receipt` (GST Tax Invoice is not active).
- `gst_registration_type = regular`.
- `seller_legal_name = ALIYA BISHT`.
- `seller_trade_name = AVELIA BLOOM`.
- `seller_state_code = 05`.
- `seller_gstin = NULL` pending exact-number confirmation.
- `seller_gstin_portal_verified = false`.
- `shipping_tax_treatment = pending_review`.
- `reverse_charge_applicable = NULL`.
- `e_invoice_status = unconfirmed`.
- `auto_issue_enabled = false`.

### Additional safeguards and migrations

Two further migrations are applied and mirrored in GitHub:
- `20261225122605_phase13_gstin_verification_and_trade_name`: adds the registered trade name, portal verification flag, server/database Mod-36 checksum validation, and blocks GST document issue unless portal verification is attested. Seller snapshot/PDF now preserve and show the registered trade name separately from the proprietor's legal name.
- `20261225122815_phase13_allow_authenticated_gstin_checksum_check`: permits authenticated Admin settings updates and service-role operations to execute the deterministic checksum validator; anonymous callers remain denied.

The GSTIN read from the photo was tested against the database checksum helper and failed; two known reference GSTIN examples passed. No checksum-candidate value has been entered into the seller profile. Do not replace the certificate's final character with the calculated value unless the original GST Portal/certificate confirms it.


## GSTIN correction supplied by owner — 25 December 2026

The user clarified the exact GST registration number as `05IJPPB0312C1ZV` (the second character after state code is letter **I**, not **L**). This corrected value passes the live database Mod-36 GSTIN checksum validator.

The exact GSTIN was saved to `public.invoice_settings.seller_gstin`. Current state:
- `seller_gstin = 05IJPPB0312C1ZV`
- `private.is_valid_gstin(seller_gstin) = true`
- `seller_gstin_portal_verified = false` (not independently verified against official GST taxpayer search)
- `document_type = payment_receipt` (GST invoicing remains inactive)
- `gst_registration_type = regular`, `seller_state_code = 05`
- Shipping tax still pending CA review; reverse-charge and e-invoice applicability remain unconfirmed.
- No product variant has HSN/rate configured; no GST Tax Invoice or Bill of Supply has been issued.

The prior certificate photo reading ending in L was a transcription/visual-reading error. Do not use that earlier reading. Official taxpayer search must still confirm Active status and the legal/trade names / principal place before setting the portal-verification flag.


## GST Portal Active status confirmed — 25 December 2026

The owner supplied a screenshot of the official GST Portal Search Taxpayer result for `05IJPPB0312C1ZV`. The visible result shows:
- Legal Name of Business: ALIYA BISHT
- Trade Name: AVELIA BLOOM
- Effective Date: 10/11/2026
- Constitution: Proprietorship
- GSTIN/UIN Status: Active
- Taxpayer Type: Regular

These values match the seller profile already stored from the certificate. Based on this supplied official-portal result, `seller_gstin_portal_verified` was changed to `true` in the live Supabase `invoice_settings` row. The GSTIN also passes the database Mod-36 checksum validator.

Live seller profile is now verified:
- GSTIN: `05IJPPB0312C1ZV`
- Portal verification flag: `true`
- Legal name: `ALIYA BISHT`
- Trade name: `AVELIA BLOOM`
- Registration: Regular
- State code: `05` (Uttarakhand)

**GST invoicing remains disabled.** `document_type` is still `payment_receipt`; shipping tax treatment remains pending CA review; reverse-charge applicability is unconfirmed; e-invoice/IRN status is unconfirmed; no product HSN/rates are configured; automatic document issue remains off. The portal screenshot does not confirm these tax decisions.
