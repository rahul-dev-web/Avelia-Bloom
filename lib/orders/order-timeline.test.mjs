import test from "node:test";
import assert from "node:assert/strict";
import { getOrderTimelineTitle } from "./order-timeline.mjs";

test("labels persisted order creation and known order states", () => {
  assert.equal(getOrderTimelineTitle("order_placed", "pending_payment"), "Order placed");
  assert.equal(getOrderTimelineTitle("order_status", "processing"), "Preparing your order");
  assert.equal(getOrderTimelineTitle("order_status", "delivered"), "Delivered");
});

test("labels persisted payment states without exposing unknown provider values", () => {
  assert.equal(getOrderTimelineTitle("payment_status", "verified"), "Payment received");
  assert.equal(getOrderTimelineTitle("payment_status", "rejected"), "Payment not completed");
  assert.equal(getOrderTimelineTitle("payment_status", "pending"), null);
  assert.equal(getOrderTimelineTitle("other", "processing"), null);
});
