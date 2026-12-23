"use client";

import Link from "next/link";
import { useCart } from "./cart-provider";

export function CartHeaderLink({ mobile = false }: { mobile?: boolean }) {
  const { itemCount, isReady } = useCart();
  const count = isReady ? itemCount : null;
  return (
    <Link
      className={mobile ? undefined : "cart-header-link"}
      href="/cart"
      aria-label={count === null ? "Open shopping bag" : `Open shopping bag, ${count} items`}
    >
      Bag{count === null ? "" : ` (${count})`}
    </Link>
  );
}
