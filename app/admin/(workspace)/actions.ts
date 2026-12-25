"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStoreAdmin } from "../../../lib/auth/admin";
import { generateInvoicePdf } from "../../../lib/invoices/generate";
import { createServiceClient } from "../../../lib/supabase/service";
import { dispatchWhatsAppBatch } from "../../../lib/notifications/whatsapp";

function field(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function optionalInteger(value: string, min = 0) {
  if (!value) return null;
  if (!/^[0-9]+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= min ? parsed : null;
}

function safeSlug(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function optionalRupeesToPaise(value: string): number | null | undefined {
  if (!value) return null;
  if (!/^[0-9]{1,8}(?:\.[0-9]{1,2})?$/.test(value)) return undefined;
  const paise = Math.round(Number(value) * 100);
  return Number.isSafeInteger(paise) && paise >= 0 ? paise : undefined;
}

function optionalPercent(value: string): number | null | undefined {
  if (!value) return null;
  if (!/^[0-9]{1,3}(?:\.[0-9]{1,2})?$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 100 ? parsed : undefined;
}

function isValidGstin(value: string): boolean {
  const normalized = value.trim().toUpperCase();
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(normalized)) return false;
  const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let total = 0;
  for (let index = 0; index < 14; index += 1) {
    const digit = alphabet.indexOf(normalized[index]);
    if (digit < 0) return false;
    const product = digit * (index % 2 === 0 ? 1 : 2);
    total += Math.floor(product / 36) + (product % 36);
  }
  return normalized[14] === alphabet[(36 - (total % 36)) % 36];
}

export async function createProduct(formData: FormData) {
  const { supabase } = await requireStoreAdmin();
  const name = field(formData, "name");
  const slug = safeSlug(field(formData, "slug") || name);
  const description = field(formData, "description");
  const primaryImage = formData.get("primaryImage");
  const primaryImageAltText = field(formData, "primaryImageAltText");
  const hasPrimaryImage = primaryImage instanceof File && primaryImage.size > 0;

  if (name.length < 2 || name.length > 120 || slug.length < 2 || slug.length > 120) {
    redirect("/admin/products?error=product-input");
  }
  if (hasPrimaryImage && (
    primaryImage.size > 10 * 1024 * 1024 ||
    !["image/jpeg", "image/png", "image/webp"].includes(primaryImage.type) ||
    primaryImageAltText.length < 3 || primaryImageAltText.length > 200
  )) {
    redirect("/admin/products?error=media-input");
  }

  const { data: product, error } = await supabase.from("store_products")
    .insert({ name, slug, description, publication_status: "draft" })
    .select("id")
    .single();
  if (error || !product) redirect("/admin/products?error=product-save");

  if (hasPrimaryImage) {
    const extension = primaryImage.type === "image/jpeg" ? "jpg" : primaryImage.type.split("/")[1];
    const storagePath = product.id + "/" + randomUUID() + "." + extension;
    const upload = await supabase.storage.from("product-media").upload(storagePath, primaryImage, {
      contentType: primaryImage.type, upsert: false, cacheControl: "31536000",
    });
    if (upload.error) {
      revalidatePath("/admin/products");
      redirect("/admin/products?saved=product&error=media-upload");
    }

    const { error: mediaError } = await supabase.from("product_media").insert({
      product_id: product.id,
      storage_path: storagePath,
      alt_text: primaryImageAltText,
      media_kind: "front",
    });
    if (mediaError) {
      await supabase.storage.from("product-media").remove([storagePath]);
      revalidatePath("/admin/products");
      redirect("/admin/products?saved=product&error=media-save");
    }
  }

  revalidatePath("/admin/products");
  revalidatePath("/shop");
  redirect("/admin/products?saved=product");
}

export async function updateProduct(formData: FormData) {
  const { supabase } = await requireStoreAdmin();
  const id = field(formData, "productId");
  const name = field(formData, "name");
  const slug = safeSlug(field(formData, "slug"));
  const description = field(formData, "description");
  if (!/^[0-9a-f-]{36}$/i.test(id) || name.length < 2 || name.length > 120 || slug.length < 2 || slug.length > 120) {
    redirect("/admin/products?error=product-input");
  }
  const { error } = await supabase.from("store_products").update({ name, slug, description }).eq("id", id);
  if (error) redirect("/admin/products?error=product-save");
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  redirect("/admin/products?saved=product-updated");
}

type MediaReadiness = { variant_id: string | null; media_kind: string; alt_text: string };
type VariantReadiness = { id: string; price_paise: number | null };

function hasPublishReadyMedia(variants: VariantReadiness[], media: MediaReadiness[]) {
  return variants.length > 0 && variants.every((variant) =>
    Number(variant.price_paise) > 0 && media.some((image) =>
      image.media_kind === "front" && image.alt_text.trim().length >= 3 &&
      (image.variant_id === null || image.variant_id === variant.id)
    )
  );
}

async function getProductReadiness(supabase: Awaited<ReturnType<typeof requireStoreAdmin>>["supabase"], productId: string) {
  const [{ data: variants, error: variantsError }, { data: media, error: mediaError }] = await Promise.all([
    supabase.from("product_variants").select("id,price_paise").eq("product_id", productId).eq("is_active", true),
    supabase.from("product_media").select("variant_id,media_kind,alt_text").eq("product_id", productId),
  ]);
  if (variantsError || mediaError) return false;
  return hasPublishReadyMedia((variants ?? []) as VariantReadiness[], (media ?? []) as MediaReadiness[]);
}

export async function setProductStatus(formData: FormData) {
  const { supabase } = await requireStoreAdmin();
  const id = field(formData, "productId");
  const status = field(formData, "status");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !["draft", "active", "archived"].includes(status)) {
    redirect("/admin/products?error=product-status");
  }
  if (status === "active" && !(await getProductReadiness(supabase, id))) {
    redirect("/admin/products?error=product-readiness");
  }
  const { error } = await supabase.from("store_products")
    .update({ publication_status: status as "draft" | "active" | "archived" }).eq("id", id);
  if (error) redirect("/admin/products?error=product-status");
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  revalidatePath("/collections/[slug]", "page");
  redirect("/admin/products?saved=status");
}

export async function createVariant(formData: FormData) {
  const { supabase } = await requireStoreAdmin();
  const productId = field(formData, "productId");
  const label = field(formData, "label");
  const sku = field(formData, "sku").toUpperCase();
  const colour = field(formData, "colour");
  const design = field(formData, "design");
  const priceText = field(formData, "priceRupees");
  const compareText = field(formData, "compareAtPriceRupees");
  const inventoryMode = field(formData, "inventoryMode");
  const hsnCode = field(formData, "hsnCode");
  const gstRateText = field(formData, "gstRate");
  const cessRateText = field(formData, "cessRate");
  const priceTaxMode = field(formData, "priceTaxMode");
  const uqcCode = field(formData, "uqcCode").toUpperCase() || "NOS";
  const pricePaise = optionalRupeesToPaise(priceText);
  const compareAtPricePaise = optionalRupeesToPaise(compareText);
  const gstRate = optionalPercent(gstRateText);
  const cessRate = optionalPercent(cessRateText) ?? 0;
  if (
    !/^[0-9a-f-]{36}$/i.test(productId) ||
    label.length < 1 || label.length > 80 ||
    (sku && sku.length > 80) ||
    !["tracked", "made_to_order", "untracked"].includes(inventoryMode) ||
    !["inclusive", "exclusive"].includes(priceTaxMode) ||
    (hsnCode && !/^[0-9]{4}([0-9]{2})?([0-9]{2})?$/.test(hsnCode)) ||
    gstRate === undefined || cessRateText && optionalPercent(cessRateText) === undefined ||
    !/^[A-Z]{2,5}$/.test(uqcCode) ||
    pricePaise === undefined ||
    compareAtPricePaise === undefined
  ) redirect("/admin/products?error=variant-input");

  const { data: targetProduct } = await supabase.from("store_products")
    .select("publication_status").eq("id", productId).maybeSingle();
  if (!targetProduct || targetProduct.publication_status === "active") {
    redirect("/admin/products?error=variant-active-product");
  }

  const { error } = await supabase.from("product_variants").insert({
    product_id: productId, label, sku: sku || null, colour: colour || null,
    design: design || null, price_paise: pricePaise, compare_at_price_paise: compareAtPricePaise,
    hsn_code: hsnCode || null, gst_rate: gstRate, cess_rate: cessRate,
    price_tax_mode: priceTaxMode, uqc_code: uqcCode,
    inventory_mode: inventoryMode as "tracked" | "made_to_order" | "untracked",
    inventory_quantity: 0, is_active: true,
  });
  if (error) redirect("/admin/products?error=variant-save");
  revalidatePath("/admin/products");
  revalidatePath("/admin/inventory");
  revalidatePath("/shop");
  redirect("/admin/products?saved=variant");
}

export async function updateVariant(formData: FormData) {
  const { supabase } = await requireStoreAdmin();
  const id = field(formData, "variantId");
  const label = field(formData, "label");
  const sku = field(formData, "sku").toUpperCase();
  const colour = field(formData, "colour");
  const design = field(formData, "design");
  const priceText = field(formData, "priceRupees");
  const compareText = field(formData, "compareAtPriceRupees");
  const hsnCode = field(formData, "hsnCode");
  const gstRateText = field(formData, "gstRate");
  const cessRateText = field(formData, "cessRate");
  const priceTaxMode = field(formData, "priceTaxMode");
  const uqcCode = field(formData, "uqcCode").toUpperCase() || "NOS";
  const pricePaise = optionalRupeesToPaise(priceText);
  const compareAtPricePaise = optionalRupeesToPaise(compareText);
  const gstRate = optionalPercent(gstRateText);
  const cessRate = optionalPercent(cessRateText) ?? 0;
  if (!/^[0-9a-f-]{36}$/i.test(id) || label.length < 1 || label.length > 80 ||
      (hsnCode && !/^[0-9]{4}([0-9]{2})?([0-9]{2})?$/.test(hsnCode)) ||
      gstRate === undefined || cessRateText && optionalPercent(cessRateText) === undefined ||
      !["inclusive", "exclusive"].includes(priceTaxMode) || !/^[A-Z]{2,5}$/.test(uqcCode) ||
      pricePaise === undefined || compareAtPricePaise === undefined) {
    redirect("/admin/products?error=variant-input");
  }
  const { data: ownerVariant } = await supabase.from("product_variants")
    .select("product_id").eq("id", id).maybeSingle();
  if (!ownerVariant) redirect("/admin/products?error=variant-input");
  const { data: ownerProduct } = await supabase.from("store_products")
    .select("publication_status").eq("id", ownerVariant.product_id).maybeSingle();
  if (!ownerProduct) redirect("/admin/products?error=variant-input");
  if (ownerProduct.publication_status === "active" && (pricePaise === null || pricePaise === undefined || pricePaise <= 0)) {
    redirect("/admin/products?error=variant-input");
  }

  const { error } = await supabase.from("product_variants").update({
    label, sku: sku || null, colour: colour || null, design: design || null,
    price_paise: pricePaise, compare_at_price_paise: compareAtPricePaise,
    hsn_code: hsnCode || null, gst_rate: gstRate, cess_rate: cessRate,
    price_tax_mode: priceTaxMode, uqc_code: uqcCode,
  }).eq("id", id);
  if (error) redirect("/admin/products?error=variant-save");
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  redirect("/admin/products?saved=variant-updated");
}

export async function uploadProductMedia(formData: FormData) {
  const { supabase } = await requireStoreAdmin();
  const productId = field(formData, "productId");
  const variantId = field(formData, "variantId") || null;
  const altText = field(formData, "altText");
  const mediaKind = field(formData, "mediaKind");
  const file = formData.get("file");
  if (
    !/^[0-9a-f-]{36}$/i.test(productId) ||
    (variantId && !/^[0-9a-f-]{36}$/i.test(variantId)) ||
    !(file instanceof File) || file.size < 1 || file.size > 10 * 1024 * 1024 ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    altText.length < 3 || altText.length > 200 ||
    !["front", "back", "detail", "lifestyle", "other"].includes(mediaKind)
  ) redirect("/admin/products?error=media-input");

  if (variantId) {
    const { data: variant } = await supabase.from("product_variants").select("id")
      .eq("id", variantId).eq("product_id", productId).maybeSingle();
    if (!variant) redirect("/admin/products?error=media-input");
  }

  const { data: lastMedia } = await supabase.from("product_media").select("sort_order")
    .eq("product_id", productId).order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
  const storagePath = productId + "/" + randomUUID() + "." + extension;
  const upload = await supabase.storage.from("product-media").upload(storagePath, file, {
    contentType: file.type, upsert: false, cacheControl: "31536000",
  });
  if (upload.error) redirect("/admin/products?error=media-upload");

  const { error } = await supabase.from("product_media").insert({
    product_id: productId, variant_id: variantId, storage_path: storagePath,
    alt_text: altText, media_kind: mediaKind as "front" | "back" | "detail" | "lifestyle" | "other",
    sort_order: (lastMedia?.sort_order ?? -1) + 1,
  });
  if (error) {
    await supabase.storage.from("product-media").remove([storagePath]);
    redirect("/admin/products?error=media-save");
  }

  revalidatePath("/admin/products");
  revalidatePath("/shop");
  redirect("/admin/products?saved=media");
}

export async function updateProductMedia(formData: FormData) {
  const { supabase } = await requireStoreAdmin();
  const productId = field(formData, "productId");
  const mediaId = field(formData, "mediaId");
  const variantId = field(formData, "variantId") || null;
  const altText = field(formData, "altText");
  const mediaKind = field(formData, "mediaKind");
  if (!/^[0-9a-f-]{36}$/i.test(productId) || !/^[0-9a-f-]{36}$/i.test(mediaId) ||
      (variantId && !/^[0-9a-f-]{36}$/i.test(variantId)) ||
      altText.length < 3 || altText.length > 200 ||
      !["front", "back", "detail", "lifestyle", "other"].includes(mediaKind)) {
    redirect("/admin/products?error=media-input");
  }

  const [{ data: product }, { data: rows }, { data: variants }] = await Promise.all([
    supabase.from("store_products").select("publication_status").eq("id", productId).maybeSingle(),
    supabase.from("product_media").select("id,variant_id,media_kind,alt_text").eq("product_id", productId),
    supabase.from("product_variants").select("id,price_paise").eq("product_id", productId).eq("is_active", true),
  ]);
  if (!product || !rows?.some((row) => row.id === mediaId)) redirect("/admin/products?error=media-update");
  if (variantId) {
    const { data: variant } = await supabase.from("product_variants").select("id")
      .eq("id", variantId).eq("product_id", productId).maybeSingle();
    if (!variant) redirect("/admin/products?error=media-input");
  }

  const nextRows = rows!.map((row) => row.id === mediaId
    ? { ...row, variant_id: variantId, alt_text: altText, media_kind: mediaKind }
    : row);
  if (product.publication_status === "active" &&
      !hasPublishReadyMedia((variants ?? []) as VariantReadiness[], nextRows as MediaReadiness[])) {
    redirect("/admin/products?error=media-readiness");
  }

  const { error } = await supabase.from("product_media").update({
    variant_id: variantId, alt_text: altText,
    media_kind: mediaKind as "front" | "back" | "detail" | "lifestyle" | "other",
  }).eq("id", mediaId).eq("product_id", productId);
  if (error) redirect("/admin/products?error=media-update");
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  redirect("/admin/products?saved=media-updated");
}

export async function reorderProductMedia(formData: FormData) {
  const { supabase } = await requireStoreAdmin();
  const productId = field(formData, "productId");
  const mediaId = field(formData, "mediaId");
  const direction = field(formData, "direction");
  if (!/^[0-9a-f-]{36}$/i.test(productId) || !/^[0-9a-f-]{36}$/i.test(mediaId) ||
      !["up", "down"].includes(direction)) redirect("/admin/products?error=media-update");

  const { data: media, error } = await supabase.from("product_media")
    .select("id,sort_order,created_at").eq("product_id", productId)
    .order("sort_order", { ascending: true }).order("created_at", { ascending: true }).order("id", { ascending: true });
  if (error || !media) redirect("/admin/products?error=media-update");
  const orderedIds = media.map((item) => item.id);
  const index = orderedIds.indexOf(mediaId);
  const nextIndex = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || nextIndex < 0 || nextIndex >= orderedIds.length) redirect("/admin/products?error=media-update");
  [orderedIds[index], orderedIds[nextIndex]] = [orderedIds[nextIndex], orderedIds[index]];

  const { error: reorderError } = await supabase.rpc("admin_reorder_product_media", {
    p_product_id: productId, p_media_ids: orderedIds,
  });
  if (reorderError) redirect("/admin/products?error=media-update");
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  redirect("/admin/products?saved=media-updated");
}

export async function replaceProductMedia(formData: FormData) {
  const { supabase } = await requireStoreAdmin();
  const productId = field(formData, "productId");
  const mediaId = field(formData, "mediaId");
  const file = formData.get("file");
  if (!/^[0-9a-f-]{36}$/i.test(productId) || !/^[0-9a-f-]{36}$/i.test(mediaId) ||
      !(file instanceof File) || file.size < 1 || file.size > 10 * 1024 * 1024 ||
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    redirect("/admin/products?error=media-input");
  }

  const { data: existing } = await supabase.from("product_media")
    .select("storage_path").eq("id", mediaId).eq("product_id", productId).maybeSingle();
  if (!existing) redirect("/admin/products?error=media-replace");

  const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
  const nextPath = productId + "/" + randomUUID() + "." + extension;
  const upload = await supabase.storage.from("product-media").upload(nextPath, file, {
    contentType: file.type, upsert: false, cacheControl: "31536000",
  });
  if (upload.error) redirect("/admin/products?error=media-upload");

  const { error } = await supabase.from("product_media")
    .update({ storage_path: nextPath }).eq("id", mediaId).eq("product_id", productId);
  if (error) {
    await supabase.storage.from("product-media").remove([nextPath]);
    redirect("/admin/products?error=media-replace");
  }

  const { data: otherReferences, error: referencesError } = await supabase.from("product_media").select("id")
    .eq("storage_path", existing.storage_path).neq("id", mediaId).limit(1);
  if (referencesError) {
    revalidatePath("/admin/products");
    redirect("/admin/products?saved=media-replaced&error=media-cleanup");
  }
  if (!otherReferences?.length) {
    const { error: cleanupError } = await supabase.storage.from("product-media").remove([existing.storage_path]);
    if (cleanupError) {
      revalidatePath("/admin/products");
      redirect("/admin/products?saved=media-replaced&error=media-cleanup");
    }
  }
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  redirect("/admin/products?saved=media-replaced");
}

export async function deleteProductMedia(formData: FormData) {
  const { supabase } = await requireStoreAdmin();
  const productId = field(formData, "productId");
  const mediaId = field(formData, "mediaId");
  if (!/^[0-9a-f-]{36}$/i.test(productId) || !/^[0-9a-f-]{36}$/i.test(mediaId)) {
    redirect("/admin/products?error=media-delete");
  }

  const [{ data: product }, { data: rows }, { data: variants }] = await Promise.all([
    supabase.from("store_products").select("publication_status").eq("id", productId).maybeSingle(),
    supabase.from("product_media").select("id,storage_path,variant_id,media_kind,alt_text").eq("product_id", productId),
    supabase.from("product_variants").select("id,price_paise").eq("product_id", productId).eq("is_active", true),
  ]);
  const current = rows?.find((row) => row.id === mediaId);
  if (!product || !current) redirect("/admin/products?error=media-delete");
  const remaining = rows!.filter((row) => row.id !== mediaId);
  if (product.publication_status === "active" &&
      !hasPublishReadyMedia((variants ?? []) as VariantReadiness[], remaining as MediaReadiness[])) {
    redirect("/admin/products?error=media-delete-blocked");
  }

  const { error } = await supabase.from("product_media").delete()
    .eq("id", mediaId).eq("product_id", productId);
  if (error) redirect("/admin/products?error=media-delete");

  const { data: otherReferences, error: referencesError } = await supabase.from("product_media").select("id")
    .eq("storage_path", current.storage_path).limit(1);
  if (referencesError) {
    revalidatePath("/admin/products");
    revalidatePath("/shop");
    redirect("/admin/products?saved=media-deleted&error=media-cleanup");
  }
  if (!otherReferences?.length) {
    const { error: cleanupError } = await supabase.storage.from("product-media").remove([current.storage_path]);
    revalidatePath("/admin/products");
    revalidatePath("/shop");
    if (cleanupError) redirect("/admin/products?saved=media-deleted&error=media-cleanup");
  }
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  redirect("/admin/products?saved=media-deleted");
}


export async function adjustInventory(formData: FormData) {
  const { supabase } = await requireStoreAdmin();
  const variantId = field(formData, "variantId");
  const delta = Number(field(formData, "quantityDelta"));
  const reason = field(formData, "reason");
  if (!/^[0-9a-f-]{36}$/i.test(variantId) || !Number.isSafeInteger(delta) ||
      delta === 0 || reason.length < 3 || reason.length > 240) {
    redirect("/admin/inventory?error=adjustment-input");
  }
  const { error } = await supabase.rpc("admin_adjust_inventory", {
    p_variant_id: variantId, p_quantity_delta: delta, p_reason: reason,
  });
  if (error) redirect("/admin/inventory?error=adjustment-save");
  revalidatePath("/admin/inventory");
  revalidatePath("/admin/products");
  redirect("/admin/inventory?saved=adjustment");
}

export async function transitionOrder(formData: FormData) {
  const { supabase } = await requireStoreAdmin();
  const orderId = field(formData, "orderId");
  const nextStatus = field(formData, "nextStatus");
  const note = field(formData, "note");
  const allowed = ["cancelled", "processing", "shipped", "delivered", "refund_pending", "refunded"];
  if (!/^[0-9a-f-]{36}$/i.test(orderId) || !allowed.includes(nextStatus)) {
    redirect("/admin/orders?error=order-transition");
  }
  const { error } = await supabase.rpc("admin_transition_order", {
    p_order_id: orderId, p_next_status: nextStatus, p_note: note,
  });
  if (error) redirect("/admin/orders?error=order-transition");
  revalidatePath("/admin/orders");
  redirect("/admin/orders?saved=order");
}

export async function reviewPayment(formData: FormData) {
  const { supabase } = await requireStoreAdmin();
  const paymentId = field(formData, "paymentId");
  const decision = field(formData, "decision");
  const reason = field(formData, "reason");
  if (!/^[0-9a-f-]{36}$/i.test(paymentId) || !["approve", "reject"].includes(decision)) redirect("/admin/orders?error=payment-review");
  const { data, error } = await supabase.rpc("admin_review_payment", {
    p_payment_id: paymentId, p_approved: decision === "approve", p_reason: reason,
  });
  if (error?.message.includes("PAYMENT_STOCK_UNAVAILABLE")) {
    redirect("/admin/orders?error=payment-stock-unavailable");
  }
  if (error) redirect("/admin/orders?error=payment-review");
  if (decision === "approve" && data && typeof data === "object" && !Array.isArray(data)) {
    const orderId = (data as Record<string, unknown>).order_id;
    const { data: invoiceSettings } = await supabase.from("invoice_settings")
      .select("auto_issue_enabled").eq("singleton_key", true).maybeSingle();
    if (typeof orderId === "string" && invoiceSettings?.auto_issue_enabled) {
      const service = createServiceClient();
      if (service) {
        const { data: queued } = await service.rpc("admin_issue_invoice", { p_order_id: orderId });
        if (queued && typeof queued === "object" && !Array.isArray(queued)) {
          const invoiceId = (queued as Record<string, unknown>).invoice_id;
          if (typeof invoiceId === "string") await generateInvoicePdf(invoiceId);
        }
      }
    }
  }
  if (decision === "approve") {
    try { await dispatchWhatsAppBatch(5); } catch { /* Payment verification must not depend on WhatsApp. */ }
  }
  revalidatePath("/admin/orders");
  revalidatePath("/admin/invoices");
  redirect("/admin/orders?saved=payment");
}

export async function saveShippingRule(formData: FormData) {
  const { user, supabase } = await requireStoreAdmin();
  const pincode = field(formData, "pincode");
  const fee = optionalInteger(field(formData, "shippingFeePaise"));
  const threshold = optionalInteger(field(formData, "freeShippingThresholdPaise"));
  const serviceable = field(formData, "isServiceable") === "on";
  const active = field(formData, "isActive") === "on";
  if (!/^[1-9][0-9]{5}$/.test(pincode) || fee === null ||
      (field(formData, "freeShippingThresholdPaise") && threshold === null)) {
    redirect("/admin/settings?error=shipping-input");
  }
  const { error } = await supabase.from("shipping_serviceability_rules").upsert({
    pincode, is_serviceable: serviceable, shipping_fee_paise: fee,
    free_shipping_min_order_paise: threshold, is_active: active, updated_by: user.id,
  });
  if (error) redirect("/admin/settings?error=shipping-save");
  revalidatePath("/admin/settings");
  redirect("/admin/settings?saved=shipping");
}

export async function saveUpiProfile(formData: FormData) {
  const { user, supabase } = await requireStoreAdmin();
  const payeeName = field(formData, "payeeName");
  const upiId = field(formData, "upiId").toLowerCase();
  const qrPath = field(formData, "qrStoragePath");
  const instructions = field(formData, "customerInstructions");
  const enable = field(formData, "enableProfile") === "on";
  if (payeeName.length < 2 || payeeName.length > 120 ||
      !/^[a-z0-9._-]{2,256}@[a-z0-9.-]{2,128}$/i.test(upiId) ||
      !qrPath.startsWith("upi/")) {
    redirect("/admin/settings?error=upi-input");
  }
  const now = new Date().toISOString();
  const { error } = await supabase.from("upi_payment_profiles").upsert({
    singleton_key: true, payee_name: payeeName, upi_id: upiId,
    qr_storage_path: qrPath, customer_instructions: instructions.slice(0, 500),
    is_enabled: enable, verified_by: enable ? user.id : null,
    verified_at: enable ? now : null, updated_by: user.id,
  });
  if (error) redirect("/admin/settings?error=upi-save");
  revalidatePath("/admin/settings");
  redirect("/admin/settings?saved=upi");
}

export async function uploadUpiQr(formData: FormData) {
  const { supabase } = await requireStoreAdmin();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size < 1 || file.size > 10 * 1024 * 1024 ||
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    redirect("/admin/settings?error=upi-qr-input");
  }
  const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
  const path = "upi/" + randomUUID() + "." + extension;
  const { error } = await supabase.storage.from("store-private").upload(path, file, {
    contentType: file.type, upsert: false, cacheControl: "3600",
  });
  if (error) redirect("/admin/settings?error=upi-qr-upload");
  revalidatePath("/admin/settings");
  redirect("/admin/settings?qr=" + encodeURIComponent(path) + "&saved=qr");
}

export async function assignProductCollection(formData: FormData) {
  const { supabase } = await requireStoreAdmin();
  const productId = field(formData, "productId");
  const categoryId = field(formData, "categoryId");
  const sortOrder = optionalInteger(field(formData, "sortOrder")) ?? 0;
  if (!/^[0-9a-f-]{36}$/i.test(productId) || !/^[0-9a-f-]{36}$/i.test(categoryId)) {
    redirect("/admin/products?error=collection-input");
  }
  const { error } = await supabase.from("product_collections").upsert({
    product_id: productId, category_id: categoryId, sort_order: sortOrder,
  });
  if (error) redirect("/admin/products?error=collection-save");
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  redirect("/admin/products?saved=collection");
}


export async function saveInvoiceSettings(formData: FormData) {
  const { user, supabase } = await requireStoreAdmin();
  const legalName = field(formData, "sellerLegalName");
  const tradeName = field(formData, "sellerTradeName");
  const address = field(formData, "sellerAddress");
  const email = field(formData, "sellerEmail");
  const phone = field(formData, "sellerPhone");
  const prefix = field(formData, "invoicePrefix").toUpperCase();
  const autoIssue = field(formData, "autoIssueEnabled") === "on";
  const documentType = field(formData, "documentType") || "payment_receipt";
  const registrationType = field(formData, "gstRegistrationType") || "unconfirmed";
  const sellerGstin = field(formData, "sellerGstin").toUpperCase();
  const sellerGstinPortalVerified = field(formData, "sellerGstinPortalVerified") === "on";
  const sellerStateCode = field(formData, "sellerStateCode");
  const gstInvoicePrefix = field(formData, "gstInvoicePrefix").toUpperCase() || "AVB";
  const shippingTaxTreatment = field(formData, "shippingTaxTreatment") || "pending_review";
  const shippingHsnCode = field(formData, "shippingHsnCode");
  const shippingGstRateText = field(formData, "shippingGstRate");
  const shippingGstRate = optionalPercent(shippingGstRateText);
  const shippingCessRateText = field(formData, "shippingCessRate");
  const shippingCessRate = optionalPercent(shippingCessRateText) ?? 0;
  const shippingPriceTaxMode = field(formData, "shippingPriceTaxMode") || "exclusive";
  const reverseChargeText = field(formData, "reverseChargeApplicable");
  const reverseChargeApplicable = reverseChargeText === "yes" ? true : reverseChargeText === "no" ? false : null;
  const eInvoiceStatus = field(formData, "eInvoiceStatus") || "unconfirmed";
  if (legalName.length < 2 || legalName.length > 160 || tradeName.length > 160 || address.length < 5 || address.length > 500 ||
      (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) || email.length > 254 || phone.length > 32 ||
      !/^[A-Z0-9]{2,12}$/.test(prefix) ||
      !["payment_receipt", "tax_invoice", "bill_of_supply"].includes(documentType) ||
      !["unconfirmed", "regular", "composition"].includes(registrationType) ||
      (sellerGstin && !isValidGstin(sellerGstin)) ||
      (sellerGstinPortalVerified && !sellerGstin) ||
      (sellerStateCode && !/^(0[1-9]|[12][0-9]|3[0-8]|97)$/.test(sellerStateCode)) ||
      (sellerGstin && sellerStateCode && sellerGstin.slice(0,2) !== sellerStateCode) ||
      !/^[A-Z0-9]{2,3}$/.test(gstInvoicePrefix) ||
      !["pending_review", "not_applicable", "taxable"].includes(shippingTaxTreatment) ||
      (shippingHsnCode && !/^[0-9]{4}([0-9]{2})?([0-9]{2})?$/.test(shippingHsnCode)) ||
      shippingGstRate === undefined || shippingCessRateText && optionalPercent(shippingCessRateText) === undefined ||
      !["inclusive", "exclusive"].includes(shippingPriceTaxMode) ||
      !["unconfirmed", "not_applicable", "required"].includes(eInvoiceStatus)) redirect("/admin/invoices?error=settings-input");

  if (documentType === "tax_invoice" && (registrationType !== "regular" || !sellerGstin || !sellerGstinPortalVerified || !sellerStateCode ||
      sellerGstin.slice(0,2) !== sellerStateCode || shippingTaxTreatment === "pending_review" ||
      reverseChargeApplicable === null || eInvoiceStatus === "unconfirmed" ||
      (shippingTaxTreatment === "taxable" && (!shippingHsnCode || shippingGstRate === null)))) {
    redirect("/admin/invoices?error=gst-configuration-incomplete");
  }
  if (documentType === "bill_of_supply" && (registrationType !== "composition" || !sellerGstin || !sellerGstinPortalVerified || !sellerStateCode ||
      sellerGstin.slice(0,2) !== sellerStateCode)) {
    redirect("/admin/invoices?error=gst-configuration-incomplete");
  }

  const { error } = await supabase.from("invoice_settings").upsert({
    singleton_key: true, document_type: documentType, gst_registration_type: registrationType,
    seller_legal_name: legalName, seller_trade_name: tradeName, seller_address: address, seller_email: email || null,
    seller_phone: phone || null, invoice_prefix: prefix, auto_issue_enabled: autoIssue,
    seller_gstin: sellerGstin || null, seller_gstin_portal_verified: sellerGstinPortalVerified, seller_state_code: sellerStateCode || null,
    gst_invoice_prefix: gstInvoicePrefix, shipping_tax_treatment: shippingTaxTreatment,
    shipping_hsn_code: shippingHsnCode || null, shipping_gst_rate: shippingGstRate,
    shipping_cess_rate: shippingCessRate, shipping_price_tax_mode: shippingPriceTaxMode,
    reverse_charge_applicable: reverseChargeApplicable, e_invoice_status: eInvoiceStatus,
    updated_by: user.id, updated_at: new Date().toISOString(),
  });
  if (error) redirect("/admin/invoices?error=settings-save");
  revalidatePath("/admin/invoices");
  redirect("/admin/invoices?saved=settings");
}

export async function issueInvoice(formData: FormData) {
  await requireStoreAdmin();
  const orderId = field(formData, "orderId");
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) redirect("/admin/invoices?error=order-id");
  const service = createServiceClient();
  if (!service) redirect("/admin/invoices?error=server-secret-missing");
  const { data, error } = await service.rpc("admin_issue_invoice", { p_order_id: orderId });
  if (error || !data || typeof data !== "object" || Array.isArray(data)) redirect("/admin/invoices?error=issue");
  const result = data as Record<string, unknown>;
  if (typeof result.invoice_id !== "string") {
    const reason = typeof result.reason === "string" ? result.reason : "blocked";
    redirect("/admin/invoices?error=" + encodeURIComponent(reason));
  }
  const generated = await generateInvoicePdf(result.invoice_id);
  revalidatePath("/admin/invoices");
  redirect(generated.ok ? "/admin/invoices?saved=issued" : "/admin/invoices?saved=queued");
}

export async function retryInvoiceGeneration(formData: FormData) {
  const { supabase } = await requireStoreAdmin();
  const invoiceId = field(formData, "invoiceId");
  if (!/^[0-9a-f-]{36}$/i.test(invoiceId)) redirect("/admin/invoices?error=invoice-id");
  const { data: invoice, error } = await supabase.from("invoice_documents").select("id,status").eq("id", invoiceId).maybeSingle();
  if (error || !invoice) redirect("/admin/invoices?error=invoice-not-found");
  if (invoice.status === "issued") redirect("/admin/invoices?saved=already-issued");
  const generated = await generateInvoicePdf(invoiceId);
  revalidatePath("/admin/invoices");
  redirect(generated.ok ? "/admin/invoices?saved=issued" : "/admin/invoices?saved=retry-failed");
}
