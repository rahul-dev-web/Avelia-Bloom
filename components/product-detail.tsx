"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState, type TouchEvent, type KeyboardEvent, type MouseEvent } from "react";
import { CatalogueProductCard } from "./catalogue-product-card";
import { ProductDeliveryChecker } from "./product-delivery-checker";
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

function getInventoryDetail(variant: ProductVariant | undefined) {
  if (!variant) return "Choose an approved option to see availability.";
  if (variant.inventoryStatus === "out_of_stock" || variant.inventoryQuantity === 0) return "This option is currently unavailable.";
  if (variant.inventoryQuantity !== null && variant.inventoryQuantity <= 5) {
    return variant.inventoryQuantity === 1 ? "Only 1 left in stock." : `Only ${variant.inventoryQuantity} left in stock.`;
  }
  if (variant.inventoryStatus === "made_to_order") return "Made to order.";
  if (variant.inventoryStatus === "unknown") return "Availability will be confirmed before purchase.";
  return "Ready to add to your bag.";
}

export function ProductDetail({ product, products }: { product: CatalogueProduct; products: CatalogueProduct[] }) {
  const [selectedVariantId, setSelectedVariantId] = useState(product.variants[0]?.id ?? "");
  const [quantity, setQuantity] = useState(1);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [cartNotice, setCartNotice] = useState("");
  const lightboxRef = useRef<HTMLDialogElement>(null);
  const touchStartXRef = useRef<number | null>(null);
  const ignoreTouchClickRef = useRef(false);
  const { addItem } = useCart();

  const selectedVariant = product.variants.find((variant) => variant.id === selectedVariantId);
  const gallery: ProductMedia[] = selectedVariant?.media.length ? selectedVariant.media : product.media;
  const activeImage = gallery[activeImageIndex] ?? gallery[0];
  const unavailable = !selectedVariant || selectedVariant.inventoryStatus === "out_of_stock" || selectedVariant.inventoryQuantity === 0;
  const maxQuantity = selectedVariant?.inventoryQuantity ?? null;
  const canIncrease = !unavailable && (maxQuantity === null || quantity < maxQuantity);
  const price = selectedVariant?.pricePaise ?? null;
  const compareAtPrice = selectedVariant?.compareAtPricePaise ?? null;
  const showCompareAtPrice = price !== null && compareAtPrice !== null && compareAtPrice > price;
  const canAddToCart = Boolean(
    selectedVariant &&
    price !== null &&
    Number.isSafeInteger(price) &&
    price >= 0 &&
    selectedVariant.inventoryQuantity !== 0 &&
    (selectedVariant.inventoryStatus === "in_stock" || selectedVariant.inventoryStatus === "made_to_order"),
  );

  function chooseVariant(variant: ProductVariant) {
    setSelectedVariantId(variant.id);
    setQuantity(1);
    setActiveImageIndex(0);
    setCartNotice("");
  }

  function changeImage(direction: -1 | 1) {
    if (gallery.length < 2) return;
    setActiveImageIndex((current) => (current + direction + gallery.length) % gallery.length);
  }

  function openLightbox() {
    if (gallery.length > 0) lightboxRef.current?.showModal();
  }

  function handleGalleryTouchStart(event: TouchEvent<HTMLButtonElement>) {
    touchStartXRef.current = event.changedTouches[0]?.clientX ?? null;
  }

  function handleGalleryTouchEnd(event: TouchEvent<HTMLButtonElement>) {
    const startX = touchStartXRef.current;
    const endX = event.changedTouches[0]?.clientX;
    touchStartXRef.current = null;
    if (startX === null || endX === undefined || gallery.length < 2) return;

    const distance = endX - startX;
    if (Math.abs(distance) < 44) return;
    ignoreTouchClickRef.current = true;
    changeImage(distance < 0 ? 1 : -1);
    window.setTimeout(() => {
      ignoreTouchClickRef.current = false;
    }, 400);
  }

  function handleGalleryClick() {
    if (ignoreTouchClickRef.current) {
      ignoreTouchClickRef.current = false;
      return;
    }
    openLightbox();
  }

  function handleLightboxKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      changeImage(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      changeImage(-1);
    }
  }

  function handleLightboxBackdrop(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) lightboxRef.current?.close();
  }

  function addSelectedToCart() {
    const added = selectedVariant ? addItem(product.id, selectedVariant.id, quantity) : false;
    setCartNotice(added
      ? `${quantity} ${quantity === 1 ? "item" : "items"} added to your bag.`
      : "This option cannot be added right now. Check its price and availability.");
  }

  return (
    <>
    <div className="product-detail-layout page-width">
      <section className="product-gallery" aria-label="Product images">
        <div className="product-gallery-main">
          {activeImage ? (
            <button
              className="product-gallery-open"
              type="button"
              onClick={handleGalleryClick}
              onTouchStart={handleGalleryTouchStart}
              onTouchEnd={handleGalleryTouchEnd}
              aria-label={`Open image ${activeImageIndex + 1} of ${gallery.length}: ${activeImage.alt}`}
            >
              <Image key={activeImage.src} src={activeImage.src} alt={activeImage.alt} fill priority sizes="(max-width: 760px) 100vw, 55vw" draggable={false} />
              <span className="product-gallery-zoom" aria-hidden="true">View larger ↗</span>
              {gallery.length > 1 ? <span className="product-image-count" aria-live="polite">{activeImageIndex + 1} / {gallery.length}</span> : null}
            </button>
          ) : (
            <div className="product-gallery-placeholder"><span>Product photography to be added</span></div>
          )}
        </div>
        {gallery.length > 1 ? (
          <>
            <div className="product-gallery-controls" aria-label="Product image controls">
              <button type="button" onClick={() => changeImage(-1)} aria-label="Previous product image">←</button>
              <span aria-live="polite">Image {activeImageIndex + 1} of {gallery.length}</span>
              <button type="button" onClick={() => changeImage(1)} aria-label="Next product image">→</button>
            </div>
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
          </>
        ) : null}
        <p className="product-gallery-caption">
          {activeImage?.kind === "detail" ? "Print detail" : activeImage?.kind === "lifestyle" ? "In use" : activeImage?.kind === "back" ? "Back view" : activeImage?.kind === "front" ? "Front view" : "A closer look"}
        </p>

        <dialog
          className="product-lightbox"
          ref={lightboxRef}
          aria-labelledby="product-lightbox-title"
          onClick={handleLightboxBackdrop}
          onKeyDown={handleLightboxKeyDown}
        >
          <div className="product-lightbox-panel">
            <h2 className="sr-only" id="product-lightbox-title">{product.name} image gallery</h2>
            <button className="product-lightbox-close" type="button" onClick={() => lightboxRef.current?.close()} aria-label="Close image viewer">×</button>
            {gallery.length > 1 ? (
              <button className="product-lightbox-arrow product-lightbox-previous" type="button" onClick={() => changeImage(-1)} aria-label="Previous image">←</button>
            ) : null}
            <div className="product-lightbox-image">
              {activeImage ? <Image key={activeImage.src} src={activeImage.src} alt={activeImage.alt} fill sizes="100vw" priority /> : null}
            </div>
            {gallery.length > 1 ? (
              <button className="product-lightbox-arrow product-lightbox-next" type="button" onClick={() => changeImage(1)} aria-label="Next image">→</button>
            ) : null}
            <div className="product-lightbox-caption">
              <span aria-live="polite">Image {activeImageIndex + 1} of {gallery.length}</span>
              <span>{activeImage?.alt}</span>
            </div>
          </div>
        </dialog>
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
          <div className="product-price-display">
            <span className="product-price">{price === null ? "Price to be announced" : formatPrice(price)}</span>
            {showCompareAtPrice ? <span className="product-compare-price">{formatPrice(compareAtPrice)}</span> : null}
          </div>
          <span className={"product-availability" + (unavailable ? " is-unavailable" : "")}>{getAvailability(selectedVariant)}</span>
        </div>
        <p className="product-stock-detail" role="status">{getInventoryDetail(selectedVariant)}</p>
        {selectedVariant?.sku ? <p className="product-sku">SKU <span>{selectedVariant.sku}</span></p> : null}

        <div className="product-options">
          <div className="product-option-heading">
            <span className="product-option-label">Colour / design</span>
            <span>{selectedVariant?.label ?? "Not announced"}</span>
          </div>
          {product.variants.length > 0 ? (
            <div className="product-variant-list" role="group" aria-label="Choose colour or design">
              {product.variants.map((variant) => {
                const selected = variant.id === selectedVariantId;
                const variantAvailability = getAvailability(variant);
                return (
                  <button
                    className={"product-variant-button" + (selected ? " is-selected" : "") + (variantAvailability === "Out of stock" ? " is-unavailable" : "")}
                    key={variant.id}
                    type="button"
                    aria-pressed={selected}
                    aria-label={`${variant.label}${variant.colour ? ", " + variant.colour : ""}. ${variantAvailability}${selected ? ". Selected" : ""}`}
                    onClick={() => chooseVariant(variant)}
                  >
                    <span>{variant.label}</span>
                    {variant.colour ? <small>{variant.colour}</small> : null}
                    {variantAvailability === "Out of stock" ? <small>Sold out</small> : null}
                  </button>
                );
              })}
            </div>
          ) : <p className="product-option-empty">Variant options will be shown once confirmed.</p>}
        </div>

        <div className="product-quantity-row">
          <span className="product-option-label">Quantity</span>
          <div className="quantity-control" role="group" aria-label="Quantity selector">
            <button type="button" onClick={() => setQuantity((current) => Math.max(1, current - 1))} disabled={quantity <= 1 || !selectedVariant} aria-label="Decrease quantity">−</button>
            <output aria-live="polite" aria-label="Selected quantity">{quantity}</output>
            <button type="button" onClick={() => setQuantity((current) => canIncrease ? current + 1 : current)} disabled={!canIncrease} aria-label="Increase quantity">+</button>
          </div>
        </div>

        <button
          className="button button-dark product-add-button"
          type="button"
          disabled={!canAddToCart}
          onClick={addSelectedToCart}
        >Add to bag</button>
        <p className="product-cart-note" aria-live="polite">
          {cartNotice || (canAddToCart ? "Your selection is ready to add to your bag." : "Add to bag becomes available when an approved price and sellable inventory are set.")}
        </p>

        <div className="product-sticky-purchase">
          <div>
            <span>{product.name}</span>
            <strong>{price === null ? "Price pending" : formatPrice(price)}</strong>
          </div>
          <button type="button" disabled={!canAddToCart} onClick={addSelectedToCart}>
            {canAddToCart ? "Add to bag" : "Unavailable"}
          </button>
        </div>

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

        <ProductDeliveryChecker />
        <div className="product-detail-note product-facts">
          <h2>Product details</h2>
          <dl>
            <div><dt>Size &amp; dimensions</dt><dd>Confirmed measurements will be listed here for this design before it is offered for sale.</dd></div>
            <div><dt>Fabric</dt><dd>Fabric composition and weight will be shown once confirmed for this design.</dd></div>
            <div><dt>Care</dt><dd>Please follow the care label supplied with the product. Design-specific care instructions will be shown when confirmed.</dd></div>
          </dl>
          <p><Link href="/shipping-returns">Delivery, returns &amp; exchanges</Link></p>
        </div>
      </section>
    </div>
    {products.filter((item) => item.id !== product.id && item.collectionSlugs.some((slug) => product.collectionSlugs.includes(slug))).length ? (
      <section className="related-products page-width" aria-labelledby="related-products-heading">
        <div className="related-products-heading"><p className="eyebrow">Keep exploring</p><h2 id="related-products-heading">You may also like</h2></div>
        <div className="related-products-grid">
          {products.filter((item) => item.id !== product.id && item.collectionSlugs.some((slug) => product.collectionSlugs.includes(slug))).slice(0,3).map((item) => <CatalogueProductCard product={item} key={item.id} />)}
        </div>
      </section>
    ) : null}
    </>
  );
}
