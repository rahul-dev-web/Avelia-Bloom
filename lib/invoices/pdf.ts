import type { Json } from "../supabase/database.types";

type RecordValue = Record<string, Json | undefined>;

function record(value: Json | null | undefined): RecordValue {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as RecordValue
    : {};
}

function text(value: Json | undefined, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function number(value: Json | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function money(paise: number): string {
  return `INR ${(paise / 100).toFixed(2)}`;
}

function addressLines(value: Json | undefined): string[] {
  const address = record(value);
  return ["line1", "line2", "area", "city", "state", "pincode", "country"]
    .map((key) => text(address[key]))
    .filter(Boolean);
}


function amountInWords(amountPaise: number): string {
  const small = ["zero","one","two","three","four","five","six","seven","eight","nine","ten","eleven","twelve","thirteen","fourteen","fifteen","sixteen","seventeen","eighteen","nineteen"];
  const tens = ["","","twenty","thirty","forty","fifty","sixty","seventy","eighty","ninety"];
  const belowHundred = (n: number): string => n < 20 ? small[n] : [tens[Math.floor(n / 10)], n % 10 ? small[n % 10] : ""].filter(Boolean).join(" ");
  const underThousand = (n: number): string => {
    const h = Math.floor(n / 100);
    const rest = n % 100;
    return [h ? small[h] + " hundred" : "", rest ? belowHundred(rest) : ""].filter(Boolean).join(" and ");
  };
  const whole = Math.floor(amountPaise / 100);
  const paise = amountPaise % 100;
  if (!Number.isSafeInteger(amountPaise) || amountPaise < 0) return "Amount unavailable";
  let remaining = whole;
  const chunks: string[] = [];
  for (const [divisor, label] of [[10000000,"crore"],[100000,"lakh"],[1000,"thousand"],[1,""]] as const) {
    const count = Math.floor(remaining / divisor);
    if (count) {
      chunks.push(underThousand(count) + (label ? " " + label : ""));
      remaining %= divisor;
    }
  }
  const rupees = chunks.length ? chunks.join(" ") : "zero";
  return (rupees + " rupees" + (paise ? " and " + underThousand(paise) + " paise" : "") + " only").toUpperCase();
}

function wrap(value: string, max = 92): string[] {
  const words = value.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (!words.length) return [""];
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    if (word.length > max) {
      if (line) lines.push(line);
      line = "";
      for (let offset = 0; offset < word.length; offset += max) {
        const part = word.slice(offset, offset + max);
        if (part.length === max) lines.push(part);
        else line = part;
      }
      continue;
    }
    if (!line) line = word;
    else if ((line + " " + word).length <= max) line += " " + word;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines;
}

const winAnsiSpecial: Record<number, number> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84,
  0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88,
  0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c,
  0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93,
  0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
  0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b,
  0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};

function pdfHex(value: string): string {
  const normalised = value
    .replace(/₹/g, "INR ")
    .replace(/[\u00a0]/g, " ")
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/•/g, "*");
  const bytes: number[] = [];
  for (const character of normalised) {
    const code = character.codePointAt(0) ?? 0;
    if (code <= 0x7f || (code >= 0xa0 && code <= 0xff)) bytes.push(code);
    else if (winAnsiSpecial[code] !== undefined) bytes.push(winAnsiSpecial[code]);
    else throw new Error("PDF_UNSUPPORTED_CHARACTER");
  }
  return bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
}

type PdfLine = { value: string; size?: number; bold?: boolean };

export type InvoicePdfInput = {
  invoice_number: string;
  document_type: "payment_receipt" | "tax_invoice" | "bill_of_supply";
  issued_at: string;
  seller_snapshot: Json;
  buyer_snapshot: Json;
  items_snapshot: Json;
  totals_snapshot: Json;
};

export function renderPaymentReceipt(input: InvoicePdfInput): Buffer {
  const seller = record(input.seller_snapshot);
  const buyer = record(input.buyer_snapshot);
  const totals = record(input.totals_snapshot);
  const items = Array.isArray(input.items_snapshot) ? input.items_snapshot : [];
  if (!input.invoice_number || !text(seller.legal_name) || !text(seller.address) || !items.length) {
    throw new Error("INVOICE_SNAPSHOT_INCOMPLETE");
  }

  const lines: PdfLine[] = [
    { value: text(seller.trade_name, "AVELIA BLOOM"), size: 19, bold: true },
    { value: "PAYMENT RECEIPT - NOT A GST TAX INVOICE", size: 10, bold: true },
    { value: `Receipt number: ${input.invoice_number}`, size: 10 },
    { value: `Issued: ${new Date(input.issued_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}`, size: 9 },
    { value: "" },
    { value: "SELLER", size: 10, bold: true },
    ...wrap("Legal name: " + text(seller.legal_name)).map((value) => ({ value })),
    ...(text(seller.trade_name) ? wrap("Trade name: " + text(seller.trade_name)).map((value) => ({ value })) : []),
    ...wrap(text(seller.address)).map((value) => ({ value })),
  ];
  const sellerContacts = [text(seller.email), text(seller.phone)].filter(Boolean).join(" | ");
  if (sellerContacts) lines.push(...wrap(sellerContacts).map((value) => ({ value })));

  lines.push({ value: "" }, { value: "BILLED TO", size: 10, bold: true });
  const buyerName = text(buyer.name);
  if (buyerName) lines.push(...wrap(buyerName).map((value) => ({ value })));
  if (text(buyer.phone)) lines.push({ value: `Phone: ${text(buyer.phone)}` });
  if (text(buyer.email)) lines.push({ value: `Email: ${text(buyer.email)}` });
  const buyerAddress = addressLines(buyer.address);
  lines.push(...buyerAddress.map((value) => ({ value })));
  if (text(record(buyer.address).stateCode)) lines.push({ value: `Billing State Code: ${text(record(buyer.address).stateCode)}` });
  if (text(buyer.pincode) && !buyerAddress.includes(text(buyer.pincode))) {
    lines.push({ value: `PIN: ${text(buyer.pincode)}` });
  }

  lines.push({ value: "" }, { value: "PURCHASE DETAILS", size: 10, bold: true });
  items.forEach((item, index) => {
    const row = record(item as Json);
    const name = [text(row.product_name, "Item"), text(row.variant_label)].filter(Boolean).join(" - ");
    const descriptors = [text(row.colour), text(row.design), text(row.sku) ? `SKU ${text(row.sku)}` : ""].filter(Boolean).join(" / ");
    lines.push(...wrap(`${index + 1}. ${name}`).map((value) => ({ value, bold: true })));
    if (descriptors) lines.push(...wrap(descriptors).map((value) => ({ value, size: 8 })));
    lines.push({ value: `Qty ${number(row.quantity)} x ${money(number(row.unit_price_paise))} = ${money(number(row.line_total_paise))}` });
  });

  lines.push(
    { value: "" },
    { value: `Subtotal: ${money(number(totals.subtotal_paise))}` },
    { value: `Discount: -${money(number(totals.discount_paise))}` },
    { value: `Shipping: ${money(number(totals.shipping_paise))}` },
    { value: `TOTAL RECEIVED: ${money(number(totals.total_paise))}`, size: 12, bold: true },
    { value: "" },
    { value: "Payment was manually verified by Avelia Bloom before this receipt was issued.", size: 9 },
    { value: "This document records payment received; it is not a GST tax invoice.", size: 9 },
    { value: "Please retain this receipt with your order records.", size: 9 },
  );

  const pages: PdfLine[][] = [];
  for (let offset = 0; offset < lines.length; offset += 48) pages.push(lines.slice(offset, offset + 48));
  const objects: string[] = [];
  const addObject = (value: string) => { objects.push(value); return objects.length; };
  const catalogId = addObject("");
  const pagesId = addObject("");
  const regularFontId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const boldFontId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const pageIds: number[] = [];

  for (const pageLines of pages) {
    let y = 786;
    const commands: string[] = [];
    pageLines.forEach((line) => {
      const size = line.size ?? 9;
      const font = line.bold ? "F2" : "F1";
      const value = line.value || " ";
      commands.push(`BT /${font} ${size} Tf 1 0 0 1 48 ${y} Tm <${pdfHex(value)}> Tj ET`);
      y -= line.value ? (size >= 18 ? 28 : 15) : 7;
    });
    const stream = commands.join("\n");
    const contentId = addObject(`<< /Length ${Buffer.byteLength(stream, "ascii")} >>\nstream\n${stream}\nendstream`);
    const pageId = addObject(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${regularFontId} 0 R /F2 ${boldFontId} 0 R >> >> /Contents ${contentId} 0 R >>`);
    pageIds.push(pageId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf, "ascii"));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, "ascii");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "ascii");
}


export type GstDocumentType = "tax_invoice" | "bill_of_supply";

export function renderGstDocument(input: InvoicePdfInput, documentType: GstDocumentType): Buffer {
  const seller = record(input.seller_snapshot);
  const buyer = record(input.buyer_snapshot);
  const totals = record(input.totals_snapshot);
  const items = Array.isArray(input.items_snapshot) ? input.items_snapshot : [];
  const isTaxInvoice = documentType === "tax_invoice";

  if (!input.invoice_number || !text(seller.legal_name) || !text(seller.address) ||
      !text(seller.gstin) || !text(seller.state_code) || !text(buyer.place_of_supply_state_code) || !items.length) {
    throw new Error("INVOICE_SNAPSHOT_INCOMPLETE");
  }
  if (isTaxInvoice && seller.registration_type !== "regular") {
    throw new Error("INVOICE_SNAPSHOT_INCOMPLETE");
  }
  if (!isTaxInvoice && seller.registration_type !== "composition") {
    throw new Error("INVOICE_SNAPSHOT_INCOMPLETE");
  }

  const issued = new Date(input.issued_at);
  const lines: PdfLine[] = [
    { value: "AVELIA BLOOM", size: 19, bold: true },
    { value: isTaxInvoice ? "TAX INVOICE" : "BILL OF SUPPLY", size: 14, bold: true },
    ...(!isTaxInvoice ? [{ value: "COMPOSITION TAXABLE PERSON - NOT ELIGIBLE TO COLLECT TAX ON SUPPLIES", size: 8, bold: true }] : []),
    { value: `Document number: ${input.invoice_number}`, size: 10, bold: true },
    { value: `Invoice date: ${issued.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}`, size: 9 },
    { value: " " },
    { value: "SUPPLIER DETAILS", size: 10, bold: true },
    ...wrap(text(seller.legal_name)).map((value) => ({ value })),
    ...wrap(text(seller.address)).map((value) => ({ value })),
    { value: `GSTIN: ${text(seller.gstin)}` },
    { value: `State Code: ${text(seller.state_code)}` },
  ];
  const sellerContacts = [text(seller.email), text(seller.phone)].filter(Boolean).join(" | ");
  if (sellerContacts) lines.push(...wrap(sellerContacts).map((value) => ({ value })));

  lines.push({ value: " " }, { value: "BILL TO / RECIPIENT", size: 10, bold: true });
  if (text(buyer.name)) lines.push(...wrap(text(buyer.name)).map((value) => ({ value })));
  const buyerAddress = addressLines(buyer.address);
  lines.push(...buyerAddress.map((value) => ({ value })));
  if (text(buyer.gstin)) lines.push({ value: `Recipient GSTIN: ${text(buyer.gstin)}` });
  else lines.push({ value: "Recipient: Unregistered / B2C" });
  if (text(buyer.phone)) lines.push({ value: `Phone: ${text(buyer.phone)}` });
  if (text(buyer.email)) lines.push({ value: `Email: ${text(buyer.email)}` });

  lines.push({ value: " " }, { value: "SHIP TO", size: 10, bold: true });
  lines.push(...addressLines(buyer.shipping_address).map((value) => ({ value })));
  if (text(buyer.pincode)) lines.push({ value: `PIN: ${text(buyer.pincode)}` });
  lines.push({ value: `Place of Supply - State Code: ${text(buyer.place_of_supply_state_code)}` });
  if (isTaxInvoice) lines.push({ value: `Reverse charge: ${seller.reverse_charge_applicable === true ? "Yes" : "No"}` });

  lines.push({ value: " " }, { value: "DESCRIPTION OF GOODS", size: 10, bold: true });
  items.forEach((item, index) => {
    const row = record(item as Json);
    const name = [text(row.product_name, "Goods"), text(row.variant_label)].filter(Boolean).join(" - ");
    const descriptors = [text(row.colour), text(row.design), text(row.sku) ? `SKU ${text(row.sku)}` : ""].filter(Boolean).join(" / ");
    const qty = number(row.quantity);
    lines.push(...wrap(`${index + 1}. ${name}`).map((value) => ({ value, bold: true })));
    if (descriptors) lines.push(...wrap(descriptors).map((value) => ({ value, size: 8 })));
    lines.push({ value: `HSN: ${text(row.hsn_code)} | Qty: ${qty} ${text(row.uqc_code, "NOS")} | Unit value: ${money(number(row.unit_price_paise))}`, size: 8 });
    lines.push({ value: `${isTaxInvoice ? "Taxable value" : "Value of supply"}: ${money(number(row.taxable_value_paise ?? row.line_total_paise))}` });
    if (isTaxInvoice) {
      lines.push({ value: `GST rate: ${number(row.gst_rate).toFixed(2)}% | Cess rate: ${number(row.cess_rate).toFixed(2)}%`, size: 8 });
      if (number(row.cgst_paise) > 0) lines.push({ value: `CGST: ${money(number(row.cgst_paise))}` });
      if (number(row.sgst_paise) > 0) lines.push({ value: `SGST: ${money(number(row.sgst_paise))}` });
      if (number(row.igst_paise) > 0) lines.push({ value: `IGST: ${money(number(row.igst_paise))}` });
      if (number(row.cess_paise) > 0) lines.push({ value: `Cess: ${money(number(row.cess_paise))}` });
    }
    lines.push({ value: " " });
  });

  const shippingValue = number(totals.shipping_paise);
  if (shippingValue > 0) {
    lines.push({ value: "SHIPPING / FREIGHT", size: 10, bold: true });
    if (number(totals.shipping_taxable_value_paise) > 0) {
      lines.push({ value: `HSN/SAC: ${text(seller.shipping_hsn_code)} | Taxable value: ${money(number(totals.shipping_taxable_value_paise))}` });
      if (number(totals.shipping_cgst_paise) > 0) lines.push({ value: `Shipping CGST: ${money(number(totals.shipping_cgst_paise))}` });
      if (number(totals.shipping_sgst_paise) > 0) lines.push({ value: `Shipping SGST: ${money(number(totals.shipping_sgst_paise))}` });
      if (number(totals.shipping_igst_paise) > 0) lines.push({ value: `Shipping IGST: ${money(number(totals.shipping_igst_paise))}` });
      if (number(totals.shipping_cess_paise) > 0) lines.push({ value: `Shipping cess: ${money(number(totals.shipping_cess_paise))}` });
    } else {
      lines.push({ value: `Shipping charge (tax treatment as configured): ${money(shippingValue)}` });
    }
  }

  lines.push({ value: " " });
  if (isTaxInvoice) {
    lines.push({ value: "TAX SUMMARY", size: 10, bold: true });
    lines.push({ value: `Taxable value: ${money(number(totals.taxable_value_paise))}` });
    lines.push({ value: `CGST: ${money(number(totals.cgst_paise))}` });
    lines.push({ value: `SGST: ${money(number(totals.sgst_paise))}` });
    lines.push({ value: `IGST: ${money(number(totals.igst_paise))}` });
    if (number(totals.cess_paise) > 0) lines.push({ value: `Cess: ${money(number(totals.cess_paise))}` });
    lines.push({ value: `Total tax: ${money(number(totals.tax_total_paise))}` });
  } else {
    lines.push({ value: "VALUE OF SUPPLY", size: 10, bold: true });
    lines.push({ value: `Goods value: ${money(number(totals.subtotal_paise))}` });
    lines.push({ value: "No GST is collected separately under the Composition Scheme.", size: 8 });
  }
  lines.push({ value: `Shipping: ${money(number(totals.shipping_paise))}` });
  lines.push({ value: `TOTAL INVOICE VALUE: ${money(number(totals.total_paise))}`, size: 13, bold: true });
  lines.push(...wrap(`Amount in words: ${amountInWords(number(totals.total_paise))}`, 84).map((value) => ({ value, size: 8 })));
  lines.push({ value: " " });
  if (isTaxInvoice) {
    lines.push({ value: "For Avelia Bloom", bold: true });
    lines.push({ value: "Authorised Signatory: ______________________________" });
    lines.push({ value: "This is a GST tax invoice issued by the registered supplier.", size: 8 });
  } else {
    lines.push({ value: "Composition taxable person - not eligible to collect tax on supplies.", size: 9, bold: true });
    lines.push({ value: "This Bill of Supply is issued under the Composition Scheme.", size: 8 });
    lines.push({ value: "For Avelia Bloom - Authorised Signatory: ______________________________", size: 8 });
  }

  const pages: PdfLine[][] = [];
  for (let offset = 0; offset < lines.length; offset += 42) pages.push(lines.slice(offset, offset + 42));
  const objects: string[] = [];
  const addObject = (value: string) => { objects.push(value); return objects.length; };
  const catalogId = addObject("");
  const pagesId = addObject("");
  const regularFontId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const boldFontId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const pageIds: number[] = [];
  for (const pageLines of pages) {
    let y = 786;
    const commands: string[] = [];
    pageLines.forEach((line) => {
      const size = line.size ?? 9;
      const font = line.bold ? "F2" : "F1";
      const value = line.value || " ";
      commands.push(`BT /${font} ${size} Tf 1 0 0 1 48 ${y} Tm <${pdfHex(value)}> Tj ET`);
      y -= line.value ? (size >= 18 ? 28 : 15) : 7;
    });
    const stream = commands.join("\n");
    const contentId = addObject(`<< /Length ${Buffer.byteLength(stream, "ascii")} >>\nstream\n${stream}\nendstream`);
    const pageId = addObject(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${regularFontId} 0 R /F2 ${boldFontId} 0 R >> >> /Contents ${contentId} 0 R >>`);
    pageIds.push(pageId);
  }
  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf, "ascii"));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, "ascii");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => { pdf += `${String(offset).padStart(10, "0")} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "ascii");
}
