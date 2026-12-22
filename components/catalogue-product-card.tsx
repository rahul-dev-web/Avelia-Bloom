import Image from "next/image";
import Link from "next/link";
import { formatPrice, type CatalogueProduct } from "../lib/catalogue";

export function CatalogueProductCard({ product }: { product: CatalogueProduct }) {
  const firstImage = product.media[0];
  const pricedVariants = product.variants
    .map((variant) => variant.pricePaise)
    .filter((price): price is number => price !== null);
  const lowestPrice = pricedVariants.length > 0 ? Math.min(...pricedVariants) : null;

  return (
    <article className="catalogue-product-card">
      <Link className="catalogue-product-image" href={`/products/${product.slug}`} aria-label={`View ${product.name}`}>
        {firstImage ? (
          <Image src={firstImage.src} alt={firstImage.alt} fill sizes="(max-width: 700px) 90vw, (max-width: 1100px) 45vw, 30vw" />
        ) : (
          <span className="catalogue-image-placeholder">Product image to be added</span>
        )}
      </Link>
      <div className="catalogue-product-meta">
        <div>
          <h2><Link href={`/products/${product.slug}`}>{product.name}</Link></h2>
          <p>{product.description}</p>
        </div>
        <span className="catalogue-product-price">
          {lowestPrice === null ? "Price to be announced" : formatPrice(lowestPrice)}
        </span>
      </div>
    </article>
  );
}
