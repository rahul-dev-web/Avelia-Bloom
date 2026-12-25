import type { Metadata } from "next";
import Image from "next/image";
import { AdminWorkspaceShell } from "../../../../components/admin/admin-workspace-shell";
import styles from "../../../../components/admin/admin-data.module.css";
import { requireStoreAdmin } from "../../../../lib/auth/admin";
import { createProduct, updateProduct, setProductStatus, createVariant, updateVariant, uploadProductMedia, assignProductCollection, updateProductMedia, reorderProductMedia, replaceProductMedia, deleteProductMedia } from "../actions";

export const metadata: Metadata = { title: "Products", robots: { index: false, follow: false } };
type SearchParams = Promise<{ saved?: string; error?: string }>;
const savedText: Record<string,string> = { product:"Draft product created.", "product-updated":"Product details saved.", status:"Publication status updated.", variant:"Variant created.", "variant-updated":"Variant details saved.", media:"Product image uploaded.", "media-updated":"Image details saved.", "media-replaced":"Product image replaced.", "media-deleted":"Product image removed.", collection:"Collection placement saved." };
const errorText: Record<string,string> = { "product-input":"Check the product name and slug.", "product-save":"Product could not be saved. Check for a duplicate slug.", "product-status":"Publication status could not be changed.", "variant-input":"Check the variant details and paise values.", "variant-active-product":"Move this product to Draft before adding a variant; add its price and image, then publish it again.", "variant-save":"Variant could not be saved. SKU values must be unique.", "media-input":"Choose a JPEG, PNG or WebP image under 10 MB and add alt text.", "media-upload":"Image upload failed.", "media-save":"Image metadata could not be saved.", "media-cleanup":"The image change was saved, but the old storage file could not be cleaned up. Admin cleanup is required.", "media-update":"Image details could not be saved.", "media-replace":"The image could not be replaced.", "media-delete":"The image could not be removed.", "media-delete-blocked":"This image is required by an active variant. Add or assign another Front image before removing it.", "media-readiness":"This change would leave an active variant without a valid Front image.", "product-readiness":"Product cannot be published yet. Every active variant needs a positive price and a shared or variant-specific Front image with alt text.", "collection-input":"Choose a valid product and collection.", "collection-save":"Collection placement could not be saved." };

export default async function ProductsPage({ searchParams }: { searchParams: SearchParams }) {
  const { supabase } = await requireStoreAdmin();
  const params = await searchParams;
  const [{ data: products }, { data: categories }] = await Promise.all([
    supabase.from("store_products").select("id,slug,name,description,publication_status,created_at,product_variants(id,sku,label,colour,design,price_paise,compare_at_price_paise,inventory_quantity,inventory_mode,is_active,hsn_code,gst_rate,cess_rate,price_tax_mode,uqc_code),product_media(id,storage_path,alt_text,media_kind,variant_id,sort_order,created_at)").order("created_at", { ascending: false }),
    supabase.from("store_categories").select("id,slug,title,category_kind").eq("is_active", true).order("sort_order"),
  ]);

  const productRows = (products ?? []).map((product) => ({
    ...product,
    product_media: [...product.product_media].sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)).map((media) => ({
      ...media,
      publicUrl: supabase.storage.from("product-media").getPublicUrl(media.storage_path).data.publicUrl,
    })),
  }));

  return (
    <AdminWorkspaceShell activeSection="products">
      <main className={styles.content}>
        <section className={styles.intro}><p className="eyebrow">Catalogue management</p><h2>Products and variants</h2><p>Create a draft, upload its primary product photo, add gallery images and variants, then publish only after the product information, price and stock are approved.</p><p className={styles.muted}>Recommended photo set: front view, back view, close-up/detail and lifestyle image. Use original product photos; do not use the full homepage mockup as a product image.</p></section>
        {params.saved && savedText[params.saved] ? <p className={styles.notice} role="status">{savedText[params.saved]}</p> : null}
        {params.error && errorText[params.error] ? <p className={styles.alert} role="alert">{errorText[params.error]}</p> : null}
        <section className={styles.panel}>
          <h3>Create product draft</h3>
          <form action={createProduct} className={styles.form} encType="multipart/form-data">
            <label className={styles.field}>Product name<input name="name" minLength={2} maxLength={120} required /></label>
            <label className={styles.field}>Slug (optional)<input name="slug" maxLength={120} placeholder="generated-from-name" /></label>
            <label className={styles.field + " " + styles.wide}>Description<textarea name="description" maxLength={4000} /></label>
            <label className={styles.field}>Primary product image (optional)<input name="primaryImage" type="file" accept="image/jpeg,image/png,image/webp" /></label>
            <label className={styles.field}>Image alt text<input name="primaryImageAltText" minLength={3} maxLength={200} placeholder="Required when an image is selected" /></label>
            <p className={styles.muted + " " + styles.wide}>The first image is saved as the Front image. You can add back, detail and lifestyle photos after the draft is created.</p>
            <button className={styles.button} type="submit">Create draft</button>
          </form>
        </section>
        <section className={styles.content}>
          <div className={styles.row}><h3>Catalogue records</h3><span className={styles.tag}>{products?.length ?? 0} products</span></div>
          {!products?.length ? <p className={styles.empty}>No product records yet. Add only owner-approved tote designs and prices; no sample products are inserted.</p> : null}
          <div className={styles.list}>
            {productRows.map((product) => (
              <article className={styles.panel} key={product.id}>
                <div className={styles.row}><h3>{product.name}</h3><span className={styles.tag}>{product.publication_status}</span></div>
                <p className={styles.muted}>/{product.slug} · {product.product_variants.length} variants · {product.product_media.length} media items</p>
                <form action={updateProduct} className={styles.form}>
                  <input type="hidden" name="productId" value={product.id} />
                  <label className={styles.field}>Name<input name="name" defaultValue={product.name} required maxLength={120} /></label>
                  <label className={styles.field}>Slug<input name="slug" defaultValue={product.slug} required maxLength={120} /></label>
                  <label className={styles.field + " " + styles.wide}>Description<textarea name="description" defaultValue={product.description} maxLength={4000} /></label>
                  <button className={styles.buttonLight} type="submit">Save product</button>
                </form>
                <form action={setProductStatus} className={styles.row}>
                  <input type="hidden" name="productId" value={product.id} />
                  <label className={styles.field}>Publication status<select name="status" defaultValue={product.publication_status}><option value="draft">Draft</option><option value="active">Active</option><option value="archived">Archived</option></select></label>
                  <button className={styles.buttonLight} type="submit">Update status</button>
                </form>
                <hr className={styles.divider} />
                <h4>Collection placement</h4>
                <form action={assignProductCollection} className={styles.row}>
                  <input type="hidden" name="productId" value={product.id} />
                  <label className={styles.field}>Collection<select name="categoryId" required defaultValue=""><option value="" disabled>Choose a collection</option>{(categories ?? []).map((category) => <option value={category.id} key={category.id}>{category.title}</option>)}</select></label>
                  <label className={styles.field}>Sort order<input name="sortOrder" type="number" min="0" defaultValue="0" /></label>
                  <button className={styles.buttonLight} type="submit">Assign</button>
                </form>
                <hr className={styles.divider} />
                <h4>Variants</h4>
                {!product.product_variants.length ? <p className={styles.muted}>No variants added yet.</p> : null}
                <div className={styles.list}>
                  {product.product_variants.map((variant) => (
                    <div className={styles.subcard} key={variant.id}>
                      <p><strong>{variant.label}</strong> · {variant.sku || "SKU pending"} · {variant.inventory_quantity} units · {variant.inventory_mode}</p>
                      <form action={updateVariant} className={styles.form}>
                        <input type="hidden" name="variantId" value={variant.id} />
                        <label className={styles.field}>Variant label<input name="label" defaultValue={variant.label} required maxLength={80} /></label>
                        <label className={styles.field}>SKU<input name="sku" defaultValue={variant.sku ?? ""} maxLength={80} /></label>
                        <label className={styles.field}>Colour<input name="colour" defaultValue={variant.colour ?? ""} maxLength={80} /></label>
                        <label className={styles.field}>Design<input name="design" defaultValue={variant.design ?? ""} maxLength={120} /></label>
                        <label className={styles.field}>Price (₹)<input name="priceRupees" type="number" min="0" step="0.01" defaultValue={variant.price_paise === null ? "" : (variant.price_paise / 100).toFixed(2)} /></label>
                        <label className={styles.field}>Compare-at price (₹)<input name="compareAtPriceRupees" type="number" min="0" step="0.01" defaultValue={variant.compare_at_price_paise === null ? "" : (variant.compare_at_price_paise / 100).toFixed(2)} /></label>
                        <label className={styles.field}>HSN code<input name="hsnCode" inputMode="numeric" maxLength={8} pattern="[0-9]{4}([0-9]{2})?([0-9]{2})?" placeholder="CA-confirmed HSN" defaultValue={variant.hsn_code ?? ""} /></label>
                        <label className={styles.field}>GST rate (%)<input name="gstRate" type="number" min="0" max="100" step="0.01" placeholder="CA-confirmed rate" defaultValue={variant.gst_rate ?? ""} /></label>
                        <label className={styles.field}>Cess rate (%)<input name="cessRate" type="number" min="0" max="100" step="0.01" defaultValue={variant.cess_rate ?? 0} /></label>
                        <label className={styles.field}>Catalogue price treatment<select name="priceTaxMode" defaultValue={variant.price_tax_mode ?? "inclusive"}><option value="inclusive">Price includes tax</option><option value="exclusive">Tax added at checkout</option></select></label>
                        <label className={styles.field}>Unit of quantity (UQC)<input name="uqcCode" maxLength={5} pattern="[A-Za-z]{2,5}" defaultValue={variant.uqc_code ?? "NOS"} /></label>
                        <button className={styles.buttonLight} type="submit">Save variant</button>
                      </form>
                    </div>
                  ))}
                </div>
                <details>
                  <summary>Add a variant</summary>
                  <form action={createVariant} className={styles.form}>
                    <input type="hidden" name="productId" value={product.id} />
                    <label className={styles.field}>Label<input name="label" required maxLength={80} placeholder="e.g. Black / Standard" /></label>
                    <label className={styles.field}>SKU<input name="sku" maxLength={80} /></label>
                    <label className={styles.field}>Colour<input name="colour" maxLength={80} /></label>
                    <label className={styles.field}>Design<input name="design" maxLength={120} /></label>
                    <label className={styles.field}>Price (₹)<input name="priceRupees" type="number" min="0" step="0.01" placeholder="e.g. 499.00" /></label>
                    <label className={styles.field}>Compare-at price (₹)<input name="compareAtPriceRupees" type="number" min="0" step="0.01" placeholder="Optional" /></label>
                    <label className={styles.field}>HSN code<input name="hsnCode" inputMode="numeric" maxLength={8} pattern="[0-9]{4}([0-9]{2})?([0-9]{2})?" placeholder="Leave blank until CA confirms" /></label>
                    <label className={styles.field}>GST rate (%)<input name="gstRate" type="number" min="0" max="100" step="0.01" placeholder="Leave blank until CA confirms" /></label>
                    <label className={styles.field}>Cess rate (%)<input name="cessRate" type="number" min="0" max="100" step="0.01" defaultValue="0" /></label>
                    <label className={styles.field}>Catalogue price treatment<select name="priceTaxMode" defaultValue="inclusive"><option value="inclusive">Price includes tax</option><option value="exclusive">Tax added at checkout</option></select></label>
                    <label className={styles.field}>Unit of quantity (UQC)<input name="uqcCode" maxLength={5} pattern="[A-Za-z]{2,5}" defaultValue="NOS" /></label>
                    <label className={styles.field}>Inventory mode<select name="inventoryMode" defaultValue="tracked"><option value="tracked">Tracked</option><option value="made_to_order">Made to order</option><option value="untracked">Untracked</option></select></label>
                    <p className={styles.muted}>Enter prices in rupees (for example, ₹499.00). HSN and GST rate must come from the client&apos;s CA; blank tax classification prevents a GST Tax Invoice. The database stores exact paise. Initial stock starts at zero.</p>
                    <button className={styles.button} type="submit">Create variant</button>
                  </form>
                </details>
                <hr className={styles.divider} />
                <h4>Product gallery</h4>
                <p className={styles.muted}>Reorder with the keyboard-accessible controls. Replace uploads a new image before switching the gallery record. Active products keep a required Front image for every active variant.</p>
                {!product.product_media.length ? <p className={styles.empty}>No product images uploaded yet. Upload the front image first, then add back, detail and lifestyle views.</p> : null}
                <div className={styles.mediaGrid} aria-label={`Product images for ${product.name}`}>
                  {product.product_media.map((media, index) => (
                    <article className={styles.mediaCard} key={media.id}>
                      <a className={styles.mediaPreview} href={media.publicUrl} target="_blank" rel="noreferrer" aria-label={`Open image ${index + 1} for ${product.name}`}>
                        <Image src={media.publicUrl} alt={media.alt_text} width={144} height={144} unoptimized className={styles.mediaThumb} />
                      </a>
                      <span>{media.media_kind} · {index + 1} of {product.product_media.length}</span>
                      <form action={updateProductMedia} className={styles.mediaForm}>
                        <input type="hidden" name="productId" value={product.id} />
                        <input type="hidden" name="mediaId" value={media.id} />
                        <label className={styles.field}>Alt text
                          <input name="altText" defaultValue={media.alt_text} minLength={3} maxLength={200} required />
                        </label>
                        <label className={styles.field}>Image type
                          <select name="mediaKind" defaultValue={media.media_kind}>
                            <option value="front">Front</option><option value="back">Back</option><option value="detail">Detail</option><option value="lifestyle">Lifestyle</option><option value="other">Other</option>
                          </select>
                        </label>
                        <label className={styles.field}>Variant association
                          <select name="variantId" defaultValue={media.variant_id ?? ""}>
                            <option value="">Shared image / entire product</option>
                            {product.product_variants.map((variant) => <option value={variant.id} key={variant.id}>{variant.label}</option>)}
                          </select>
                        </label>
                        <button className={styles.buttonLight} type="submit">Save image details</button>
                      </form>
                      <div className={styles.row}>
                        <form action={reorderProductMedia}>
                          <input type="hidden" name="productId" value={product.id} />
                          <input type="hidden" name="mediaId" value={media.id} />
                          <button className={styles.buttonLight} name="direction" value="up" type="submit" disabled={index === 0} aria-label={`Move image ${index + 1} earlier`}>Move up</button>
                        </form>
                        <form action={reorderProductMedia}>
                          <input type="hidden" name="productId" value={product.id} />
                          <input type="hidden" name="mediaId" value={media.id} />
                          <button className={styles.buttonLight} name="direction" value="down" type="submit" disabled={index === product.product_media.length - 1} aria-label={`Move image ${index + 1} later`}>Move down</button>
                        </form>
                      </div>
                      <form action={replaceProductMedia} encType="multipart/form-data" className={styles.mediaForm}>
                        <input type="hidden" name="productId" value={product.id} />
                        <input type="hidden" name="mediaId" value={media.id} />
                        <label className={styles.field}>Replace file
                          <input name="file" type="file" accept="image/jpeg,image/png,image/webp" required />
                        </label>
                        <button className={styles.buttonLight} type="submit">Replace image</button>
                      </form>
                      <form action={deleteProductMedia}>
                        <input type="hidden" name="productId" value={product.id} />
                        <input type="hidden" name="mediaId" value={media.id} />
                        <button className={styles.buttonLight} type="submit" aria-label={`Delete image ${index + 1} from ${product.name}`}>Delete image</button>
                      </form>
                    </article>
                  ))}
                </div>
                <form action={uploadProductMedia} encType="multipart/form-data" className={styles.form}>
                  <input type="hidden" name="productId" value={product.id} />
                  <label className={styles.field}>Image file<input name="file" type="file" accept="image/jpeg,image/png,image/webp" required /></label>
                  <label className={styles.field}>Alt text<input name="altText" minLength={3} maxLength={200} required /></label>
                  <label className={styles.field}>Attach image to variant<select name="variantId" defaultValue=""><option value="">Entire product / shared image</option>{product.product_variants.map((variant) => <option value={variant.id} key={variant.id}>{variant.label}</option>)}</select></label>
                  <label className={styles.field}>Media type<select name="mediaKind" defaultValue="front"><option value="front">Front</option><option value="back">Back</option><option value="detail">Detail</option><option value="lifestyle">Lifestyle</option><option value="other">Other</option></select></label>
                  <button className={styles.buttonLight} type="submit">Upload gallery image</button>
                </form>
              </article>
            ))}
          </div>
        </section>
      </main>
    </AdminWorkspaceShell>
  );
}
