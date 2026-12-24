# Phase 6 — Invoice automation

## Implemented document type

Phase 6 currently issues a **non-GST payment receipt**, not a GST tax invoice. The document type is deliberately constrained in the database to `payment_receipt`. No GSTIN, tax rate, tax split, legal registration, or seller address is inferred. The owner must approve the seller legal name/address and confirm that a non-GST receipt is the correct document for the business before enabling issuance.

## Flow

1. Admin saves the seller legal name, address, optional email/phone, and a 2–12 character receipt prefix in `invoice_settings`.
2. Automatic issuance can be enabled only with those required seller fields. Admins can also issue a receipt manually for an individually verified order even when automatic issuance is off.
3. When the payment-review transaction changes an order to `order_status=paid` and `payment_status=verified`, a database trigger queues one invoice document only when automatic issuance is enabled. Admin manual issue uses the same verified-order check. Sequence-based numbers are unique under concurrent transactions. A unique `order_id` constraint and idempotent queue logic prevent duplicate records for an order.
4. The admin payment action attempts to render and store the PDF. If PDF generation/storage fails, payment verification remains successful and the invoice remains failed/pending for an admin retry.
5. PDFs are saved in the private `invoice-documents` bucket. The admin register signs a download URL for 90 seconds.
6. Customer access is available at `/order/[token]/invoice`. The token is SHA-256 hashed and validated against expiry/revocation in the database. The download route only returns a 120-second signed private Storage URL for an issued receipt.

## Security and retention

- Invoice settings and records have RLS. Only store admins can read settings and invoice records; invoice snapshots are read-only to authenticated admins and only the service role can update PDF metadata. Customer access goes through service-only token RPCs.
- Anonymous/authenticated users cannot execute customer invoice RPCs directly.
- Storage is private, restricted to PDF and 5 MB. Admin access uses a short-lived signed link. Customer links do not expose the storage path or seller/buyer snapshots in the page payload.
- Invoice snapshots preserve seller, buyer, item and totals as they existed when the paid order was confirmed.
- The database sequence may have gaps after transaction retries; it guarantees uniqueness, not gaplessness. Never reuse a document number.

## Owner configuration required

- Approve the legal seller name and business address exactly as printed.
- Confirm whether the business should issue this non-GST payment receipt or requires a GST tax invoice. GST tax invoices are not implemented by this phase's receipt-only template.
- Set the optional receipt contact details and a chosen prefix.
- Enable automatic receipt issuance only after reviewing those details.
- Keep the Vercel `SUPABASE_SECRET_KEY` configured server-side; it is not a public browser key.

## Acceptance checks (not yet performed)

- Verify a payment; confirm one sequence number and one invoice record are created.
- Retry the payment-review request and confirm the same invoice record/number remains.
- Generate the PDF, inspect seller/buyer/item/totals snapshots and verify the file signature opens as a PDF.
- Re-run generation and confirm the stored object path/document number is unchanged.
- Check a customer token before expiry, after revocation, and after expiry.
- Confirm an unverified order cannot receive an invoice, anonymous users cannot read invoice tables, and expired signed links stop working.
- Confirm the correct legal/tax document type and wording with the business owner/accountant.

The PDF renderer uses the standard WinAnsi font set. Characters outside that set are rejected rather than silently corrupted; those records will show a failed-generation reason and require an appropriate Unicode-font enhancement or ASCII-approved seller/customer spelling before issuance.
