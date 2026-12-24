import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteFooter } from "../../../components/site-footer";
import { SiteHeader } from "../../../components/site-header";
import { OrderStatusView } from "../../../components/order-status-view";
import { getPublicOrderStatus } from "../../../lib/orders/read-status";

type Props = { params: Promise<{ token: string }> };
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Shipment tracking",
  description: "Secure shipment tracking for Avelia Bloom orders.",
  robots: { index: false, follow: false },
};

export default async function TrackingRoute({ params }: Props) {
  const { token } = await params;
  const order = await getPublicOrderStatus(token);
  if (!order) notFound();
  return <div className="site-shell"><SiteHeader /><OrderStatusView token={token} order={order} /><SiteFooter /></div>;
}
