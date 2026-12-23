"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useCart } from "./cart-provider";
import {
  collectionDefinitions,
  formatPrice,
  type CatalogueProduct,
  type ProductMedia,
  type ProductVariant,
} from "../lib/catalogue";

function getAvailability(variant: ProductVariant | undefined) {
  if (!variant) return "Options to be announced";
  if (variant.inventoryStatus === "out_of_stock" || variant.inventoryQuantity === 0) return "Out of stock";
  if (variant.inventoryStatus === "in_stock") return "In stock";
  if (variant.inventoryStatus === "made_to_order") return "Made to order";
  return "Availability to be confirmed";
}

export function ProductDetail({ product }: { product: CatalogueProduct }) {
  const [selectedVariantId, setSelectedVariantId] = useState(product.variants[0]?.id ?? "");
  const [quantity, setQuantity] = useState(1);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [cartNotice, setCartNotice] = useState("");
  const { addItem } = useCart();
  const selectedVariant = product.variants.find((variant) => variant.id === selectedVariantId);
  const gallery: ProductMedia[] = selectedVariant?.media.length ? selectedVariant.media : product.media;
  const activeImage = gallery[activeImageIndex] ?? gallery[0];
  const unavailable = !selectedVariant || selectedVariant.inventoryStatus === "out_of_stock" || selectedVariant.inventoryQuantity === 0;
  const maxQuantity = selectedVariant?.inventoryQuantity ?? null;
  const canIncrease = !unavailable && (maxQuantity === null || quantity < maxQuantity);
  const price = selectedVariant?.pricePaise ?? null;
  const canAddToCart = Boolean(
    selectedVariant &&
    price !== null &&
    price >= 0 &&
    selectedVariant.inventoryQuantity !== 0 &&
    (selectedVariant.inventoryStatus === "in_stock" || selectedVariant.inventoryStatus === "made_to_order"),
  );

  function chooseVariant(variant: ProductVariant) {
    setSelectedVariantId(variant.id);
    setQuantity(1);
    setActiveImageIndex(0);
  }

  return (
    <div className="product-detail-layout page-width">
      <section className="product-gallery" aria-label="Product images">
        <div className="product-gallery-main">
          {activeImage ? (
            <Image key={activeImage.src} src={activeImage.src} alt={activeImage.alt} fill priority sizes="(max-width: 760px) 100vw, 55vw" />
          ) : (
            <div className="product-gallery-placeholder"><span>Product photography to be added</span></div>
          )}
          {gallery.length > 1 ? <span className="product-image-count" aria-live="polite">{activeImageIndex + 1} / {gallery.length}</span> : null}
        </div>
        {gallery.length > 1 ? (
          <div className="product-gallery-thumbnails" aria-label="Choose product image">
            {gallery.map((image, index) => (
              <button
                className={"product-gallery-thumbnail" + (index === activeImageIndex ? " is-active" : "")}
                key={image.src + "-" + index}
                type="button"
                aria-label={"Show image " + (index + 1) + ": " + image.alt}
                aria-pressed={index === activeImageIndex}
                onClick={() => setActiveImageIndex(index)}
              >
                <Image src={image.src} alt="" fill sizes="88px" />
              </button>
            ))}
          </div>
        ) : null}
        <p className="product-gallery-caption">
          {activeImage?.kind === "detail" ? "Print detail" : activeImage?.kind === "lifestyle" ? "In use" : activeImage?.kind === "back" ? "Back view" : activeImage?.kind === "front" ? "Front view" : "A closer look"}
        </p>
      </section>

      <section className="product-information" aria-labelledby="product-title">
        <nav className="breadcrumbs product-breadcrumbs" aria-label="Breadcrumb">
          <Link href="/">Home</Link><span aria-hidden="true">/</span>
          <Link href="/shop">Shop all</Link><span aria-hidden="true">/</span>
          <span aria-current="page">{product.name}</span>
        </nav>
        <p className="eyebrow">Avelia Bloom · Everyday, your way</p>
        <h1 id="product-title">{product.name}</h1>
        <p className="product-description">{product.description}</p>

        <div className="product-price-row">
          <span className="product-price">{price === null ? "Price to be announced" : formatPrice(price)}</span>
          <span className={"product-availability" + (unavailable ? " is-unavailable" : "")}>{getAvailability(selectedVariant)}</span>
        </div>

        <div className="product-options">
          <div className="product-option-heading">
            <span className="product-option-label">Colour / design</span>
            <span>{selectedVariant?.label ?? "Not announced"}</span>
          </div>
          {product.variants.length > 0 ? (
            <div className="product-variant-list" role="group" aria-label="Choose colour or design">
              {product.variants.map((variant) => (
                <button
                  className={"product-variant-button" + (variant.id === selectedVariantId ? " is-selected" : "")}
                  key={variant.id}
                  type="button"
                  aria-pressed={variant.id === selectedVariantId}
                  onClick={() => chooseVariant(variant)}
                >{variant.label}</button>
              ))}
            </div>
          ) : <p className="product-option-empty">Variant options will be shown once confirmed.</p>}
        </div>

        <div className="product-quantity-row">
          <span className="product-option-label">Quantity</span>
          <div className="quantity-control" aria-label="Quantity selector">
            <button type="button" onClick={() => setQuantity((current) => Math.max(1, current - 1))} disabled={quantity <= 1 || !selectedVariant} aria-label="Decrease quantity">−</button>
            <output aria-live="polite" aria-label="Selected quantity">{quantity}</output>
            <button type="button" onClick={() => setQuantity((current) => canIncrease ? current + 1 : current)} disabled={!canIncrease} aria-label="Increase quantity">+</button>
          </div>
        </div>

        <button
          className="button button-dark product-add-button"
          type="button"
          disabled={!canAddToCart}
          onClick={() => {
            const added = selectedVariant ? addItem(product.id, selectedVariant.id, quantity) : false;
            setCartNotice(added ? `${quantity} ${quantity === 1 ? "item" : "items"} added to your bag.` : "This option cannot be added right now.");
          }}
        >Add to bag</button>
        <p className="product-cart-note" aria-live="polite">
          {cartNotice || (canAddToCart ? "Your selection is ready to add to your bag." : "Add to bag becomes available when an approved price and sellable inventory are set.")}
        </p>

        {product.collectionSlugs.length > 0 ? (
          <div className="product-collection-tags">
            <span className="product-option-label">In the edit</span>
            <div>
              {product.collectionSlugs.map((slug) => {
                const collection = collectionDefinitions.find((item) => item.slug === slug);
                return collection ? <Link href={"/collections/" + slug} key={slug}>{collection.title}</Link> : null;
              })}
            </div>
          </div>
        ) : null}

        <div className="product-detail-note"><p>Product dimensions, fabric and care details will appear here after the specifications are verified.</p></div>
      </section>
    </div>
  );
}
