import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteFooter } from "../../../../components/site-footer";
import { SiteHeader } from "../../../../components/site-header";
import { CustomerInvoiceView } from "../../../../components/customer-invoice-view";
import { getCustomerInvoiceStatus } from "../../../../lib/invoices/customer";

type Props = { params: Promise<{ token: string }> };
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Order payment receipt",
  description: "Secure payment receipt access for Avelia Bloom customers.",
  robots: { index: false, follow: false },
};

export default async function OrderInvoiceRoute({ params }: Props) {
  const { token } = await params;
  const result = await getCustomerInvoiceStatus(token);
  if (result.kind === "invalid" || result.kind === "not_found") notFound();
  if (result.kind === "unavailable") {
    return <div className="site-shell"><SiteHeader /><main className="page-width" style={{ paddingBlock: "5rem" }}><h1>Receipt service temporarily unavailable</h1><p>Please try again later. This page does not expose invoice or customer data while the service is unavailable.</p></main><SiteFooter /></div>;
  }
  return <div className="site-shell"><SiteHeader /><CustomerInvoiceView token={token} data={result.invoice} /><SiteFooter /></div>;
}
