const ORDER_STATUS_TITLES = {
  paid: "Order confirmed",
  processing: "Preparing your order",
  shipped: "Handed to the carrier",
  delivered: "Delivered",
  cancelled: "Order cancelled",
  refund_pending: "Refund review started",
  refunded: "Refund completed",
};

const PAYMENT_STATUS_TITLES = {
  submitted: "Payment submitted",
  verified: "Payment received",
  rejected: "Payment not completed",
  refunded: "Payment refunded",
};

export function getOrderTimelineTitle(type, status) {
  if (type === "order_placed") return "Order placed";
  if (type === "order_status") return ORDER_STATUS_TITLES[status] ?? null;
  if (type === "payment_status") return PAYMENT_STATUS_TITLES[status] ?? null;
  return null;
}
