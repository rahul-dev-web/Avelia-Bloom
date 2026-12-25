import "server-only";

import { createHash } from "node:crypto";
import { createServiceClient } from "../supabase/service";
import { renderGstDocument, renderPaymentReceipt, type InvoicePdfInput } from "./pdf";

export type InvoiceGenerationResult =
  | { ok: true; status: "issued"; invoiceNumber: string }
  | { ok: false; status: "unavailable" | "failed"; reason: string };

export async function generateInvoicePdf(invoiceId: string): Promise<InvoiceGenerationResult> {
  if (!/^[0-9a-f-]{36}$/i.test(invoiceId)) return { ok: false, status: "failed", reason: "invalid_invoice_id" };
  const supabase = createServiceClient();
  if (!supabase) return { ok: false, status: "unavailable", reason: "server_secret_missing" };
  const { data: invoice, error } = await supabase.from("invoice_documents")
    .select("id,invoice_number,document_type,status,seller_snapshot,buyer_snapshot,items_snapshot,totals_snapshot,issued_at,pdf_storage_path")
    .eq("id", invoiceId).maybeSingle();
  if (error || !invoice) return { ok: false, status: "failed", reason: "invoice_record_unavailable" };
  if (invoice.status === "issued" && invoice.pdf_storage_path) return { ok: true, status: "issued", invoiceNumber: invoice.invoice_number };
  const documentTypes = ["payment_receipt", "tax_invoice", "bill_of_supply"] as const;
  const documentType = documentTypes.find((type) => type === invoice.document_type);
  if (!documentType) return { ok: false, status: "failed", reason: "unsupported_document_type" };
  const invoiceInput: InvoicePdfInput = { ...invoice, document_type: documentType };
  const storagePath = `invoices/${invoice.id}/${invoice.invoice_number}.pdf`;
  try {
    const pdf = documentType === "tax_invoice" || documentType === "bill_of_supply"
      ? renderGstDocument(invoiceInput, documentType)
      : renderPaymentReceipt(invoiceInput);
    const digest = createHash("sha256").update(pdf).digest("hex");
    const { error: uploadError } = await supabase.storage.from("invoice-documents").upload(storagePath, pdf, {
      contentType: "application/pdf", cacheControl: "0", upsert: true,
    });
    if (uploadError) throw new Error("invoice_storage_upload_failed");
    const { error: updateError } = await supabase.from("invoice_documents").update({
      status: "issued", pdf_storage_path: storagePath, pdf_sha256: digest,
      generated_at: new Date().toISOString(), generation_error: null, updated_at: new Date().toISOString(),
    }).eq("id", invoice.id);
    if (updateError) throw new Error("invoice_metadata_update_failed");
    return { ok: true, status: "issued", invoiceNumber: invoice.invoice_number };
  } catch (cause) {
    const reason = cause instanceof Error && cause.message === "PDF_UNSUPPORTED_CHARACTER" ? "pdf_unsupported_character"
      : cause instanceof Error && cause.message === "INVOICE_SNAPSHOT_INCOMPLETE" ? "invoice_snapshot_incomplete"
      : "invoice_generation_failed";
    await supabase.from("invoice_documents").update({ status: "failed", generation_error: reason, updated_at: new Date().toISOString() }).eq("id", invoice.id);
    return { ok: false, status: "failed", reason };
  }
}
