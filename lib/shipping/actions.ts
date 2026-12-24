"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStoreAdmin } from "../auth/admin";
import { createServiceClient } from "../supabase/service";
import { persistDelhiveryPayload } from "./persist";
import { dispatchWhatsAppBatch } from "../notifications/whatsapp";
import {
  calculateDelhiveryFreight,
  cancelDelhiveryShipment,
  checkDelhiveryPincode,
  createDelhiveryManifest,
  DelhiveryError,
  extractWaybill,
  fetchDelhiveryLabel,
  trackDelhiveryShipment,
  type DelhiveryEnvironment,
  type DelhiverySettings,
} from "./delhivery";

const field = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
};
const environment = (value: string): DelhiveryEnvironment =>
  value === "production" ? "production" : "staging";
const isRedirect = (error: unknown) =>
  error instanceof Error && "digest" in error &&
  typeof error.digest === "string" && error.digest.startsWith("NEXT_REDIRECT");
const decimal = (value: string, min: number, max: number) => {
  if (!/^[0-9]+(?:\.[0-9]{1,2})?$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : null;
};

export async function saveDelhiverySettings(form: FormData) {
  const { user, supabase } = await requireStoreAdmin();
  const env = field(form, "environment");
  const originPin = field(form, "originPincode");
  const originCity = field(form, "originCity");
  const originState = field(form, "originState");
  const pickup = field(form, "pickupLocationName");
  const seller = field(form, "sellerName");
  const returnAddress = field(form, "sellerAddress");
  const phone = field(form, "sellerPhone").replace(/[\s()+-]/g, "");
  const weight = Number(field(form, "packageWeightGrams"));
  const length = decimal(field(form, "packageLengthCm"), 0.01, 300);
  const width = decimal(field(form, "packageWidthCm"), 0.01, 300);
  const height = decimal(field(form, "packageHeightCm"), 0.01, 300);
  const mode = field(form, "shippingMode");
  const enabled = field(form, "enabled") === "on";
  if (!["staging", "production"].includes(env) ||
      !/^[1-9][0-9]{5}$/.test(originPin) || originCity.length < 2 ||
      originState.length < 2 || pickup.length < 2 || seller.length < 2 ||
      returnAddress.length < 8 || !/^[6-9][0-9]{9}$/.test(phone) ||
      !Number.isInteger(weight) || weight < 1 || weight > 100000 ||
      length === null || width === null || height === null ||
      !["Surface", "Express"].includes(mode)) {
    redirect("/admin/shipping?error=settings");
  }
  const { error } = await supabase.from("shipping_settings").upsert({
    singleton_key: true,
    environment: env,
    origin_pincode: originPin,
    origin_city: originCity,
    origin_state: originState,
    pickup_location_name: pickup,
    seller_name: seller,
    seller_address: returnAddress,
    seller_phone: phone,
    package_weight_grams: weight,
    package_length_cm: length,
    package_width_cm: width,
    package_height_cm: height,
    shipping_mode: mode,
    enabled,
    updated_by: user.id,
    updated_at: new Date().toISOString(),
  });
  if (error) redirect("/admin/shipping?error=settings-save");
  revalidatePath("/admin/shipping");
  redirect("/admin/shipping?saved=settings");
}

export async function testDelhiveryPincode(form: FormData) {
  await requireStoreAdmin();
  const pin = field(form, "pincode");
  const service = createServiceClient();
  if (!service) redirect("/admin/shipping?error=server-secret");
  const { data: settings } = await service.from("shipping_settings")
    .select("*").eq("singleton_key", true).maybeSingle();
  if (!settings) redirect("/admin/shipping?error=settings-missing");
  try {
    const check = await checkDelhiveryPincode(pin, environment(settings.environment));
    let freight: number | null = null;
    if (check.serviceable) {
      try {
        freight = await calculateDelhiveryFreight(pin, settings as DelhiverySettings);
      } catch {
        freight = null;
      }
    }
    redirect("/admin/shipping?pin=" + encodeURIComponent(pin) +
      "&serviceable=" + String(check.serviceable) +
      "&message=" + encodeURIComponent(check.message) +
      (freight === null ? "" : "&freight=" + freight));
  } catch (error) {
    if (isRedirect(error)) throw error;
    const message = error instanceof DelhiveryError ? error.message : "Provider check failed.";
    redirect("/admin/shipping?pin=" + encodeURIComponent(pin) + "&message=" + encodeURIComponent(message));
  }
}

export async function createDelhiveryShipment(form: FormData) {
  await requireStoreAdmin();
  const orderId = field(form, "orderId");
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) redirect("/admin/shipping?error=order-id");
  const service = createServiceClient();
  if (!service) redirect("/admin/shipping?error=server-secret");
  const [{ data: order }, { data: settings }] = await Promise.all([
    service.from("orders").select(
      "id,order_number,customer_name,customer_phone,shipping_address,shipping_pincode,order_status,payment_status,total_paise",
    ).eq("id", orderId).maybeSingle(),
    service.from("shipping_settings").select("*").eq("singleton_key", true).maybeSingle(),
  ]);
  if (!order || order.order_status !== "paid" || order.payment_status !== "verified") {
    redirect("/admin/shipping?error=order-not-paid");
  }
  if (!settings || !settings.enabled) redirect("/admin/shipping?error=provider-setup");
  const selectedEnvironment = environment(settings.environment);
  const expectedToken = selectedEnvironment === "production"
    ? process.env.DELHIVERY_PRODUCTION_API_TOKEN
    : process.env.DELHIVERY_STAGING_API_TOKEN;
  if (!expectedToken) redirect("/admin/shipping?error=provider-setup");

  const { data: items } = await service.from("order_items")
    .select("product_name_snapshot,variant_label_snapshot,quantity")
    .eq("order_id", order.id);
  if (!items?.length) redirect("/admin/shipping?error=order-items");
  const address = typeof order.shipping_address === "object" &&
    order.shipping_address !== null && !Array.isArray(order.shipping_address)
    ? order.shipping_address as Record<string, unknown> : {};
  const addressValue = (key: string) =>
    typeof address[key] === "string" ? String(address[key]).trim() : "";
  const recipientAddress = [addressValue("line1"), addressValue("line2")].filter(Boolean).join(", ");
  if (recipientAddress.length < 4 || addressValue("city").length < 2 || addressValue("state").length < 2) {
    redirect("/admin/shipping?error=address-incomplete");
  }

  const { data: prior } = await service.from("shipments")
    .select("id,creation_status,awb")
    .eq("order_id", order.id).eq("shipment_type", "outbound").maybeSingle();
  if (prior) redirect("/admin/shipping?error=shipment-exists");

  const { data: claim, error: claimError } = await service.from("shipments").insert({
    order_id: order.id,
    carrier: "delhivery",
    shipment_type: "outbound",
    shipment_status: "pending",
    creation_status: "creating",
    provider_reference: order.order_number,
    provider_metadata: { environment: selectedEnvironment },
  }).select("id").single();
  if (claimError || !claim) redirect("/admin/shipping?error=shipment-claim");

  try {
    const serviceability = await checkDelhiveryPincode(order.shipping_pincode, selectedEnvironment);
    if (!serviceability.serviceable) {
      await service.from("shipments").update({
        creation_status: "failed",
        last_error: serviceability.message,
        updated_at: new Date().toISOString(),
      }).eq("id", claim.id);
      redirect("/admin/shipping?error=pin-not-serviceable");
    }
    const description = items.map((item) =>
      [item.product_name_snapshot, item.variant_label_snapshot, "x" + item.quantity]
        .filter(Boolean).join(" "),
    ).join(", ").slice(0, 240);
    const payload: Record<string, unknown> = {
      name: order.customer_name,
      add: recipientAddress,
      city: addressValue("city"),
      state: addressValue("state"),
      country: "India",
      pin: order.shipping_pincode,
      phone: order.customer_phone,
      order: order.order_number,
      payment_mode: "Prepaid",
      products_desc: description,
      cod_amount: "0",
      total_amount: (order.total_paise / 100).toFixed(2),
      quantity: String(items.reduce((sum, item) => sum + item.quantity, 0)),
      weight: String(settings.package_weight_grams),
      shipment_length: String(settings.package_length_cm),
      shipment_width: String(settings.package_width_cm),
      shipment_height: String(settings.package_height_cm),
      shipping_mode: settings.shipping_mode,
      seller_name: settings.seller_name,
      seller_add: settings.seller_address,
      seller_inv: order.order_number,
      return_name: settings.seller_name,
      return_address: settings.seller_address,
      return_pin: settings.origin_pincode,
      return_city: settings.origin_city,
      return_state: settings.origin_state,
      return_country: "India",
      return_phone: settings.seller_phone,
      waybill: "",
    };
    const providerResponse = await createDelhiveryManifest(
      selectedEnvironment,
      settings as DelhiverySettings,
      payload,
    );
    const awb = extractWaybill(providerResponse);
    if (!awb) {
      await service.from("shipments").update({
        creation_status: "unknown",
        last_error: "Delhivery response did not contain an AWB. Reconcile by order reference before retrying.",
        updated_at: new Date().toISOString(),
      }).eq("id", claim.id);
      redirect("/admin/shipping?error=manifest-unknown");
    }
    const { error: saveError } = await service.from("shipments").update({
      awb,
      shipment_status: "created",
      creation_status: "created",
      last_error: null,
      updated_at: new Date().toISOString(),
    }).eq("id", claim.id);
    if (saveError) {
      await service.from("shipments").update({
        creation_status: "unknown",
        last_error: "AWB was returned but local persistence failed. Reconcile before retrying.",
      }).eq("id", claim.id);
      redirect("/admin/shipping?error=manifest-record");
    }
    revalidatePath("/admin/shipping");
    revalidatePath("/admin/orders");
    revalidatePath("/order/[token]", "page");
    redirect("/admin/shipping?saved=shipment");
  } catch (error) {
    if (isRedirect(error)) throw error;
    const message = error instanceof DelhiveryError ? error.message : "Manifest outcome is uncertain.";
    const status = error instanceof DelhiveryError ? error.status : null;
    await service.from("shipments").update({
      creation_status: status && status < 500 ? "failed" : "unknown",
      last_error: message.slice(0, 500),
      updated_at: new Date().toISOString(),
    }).eq("id", claim.id);
    redirect("/admin/shipping?error=" +
      (status && status < 500 ? "manifest-rejected" : "manifest-unknown"));
  }
}

export async function refreshDelhiveryShipment(form: FormData) {
  await requireStoreAdmin();
  const id = field(form, "shipmentId");
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/admin/shipping?error=shipment-id");
  const service = createServiceClient();
  if (!service) redirect("/admin/shipping?error=server-secret");
  const [{ data: shipment }, { data: settings }] = await Promise.all([
    service.from("shipments").select("id,awb,provider_reference").eq("id", id).maybeSingle(),
    service.from("shipping_settings").select("environment").eq("singleton_key", true).maybeSingle(),
  ]);
  if (!shipment?.awb || !settings) redirect("/admin/shipping?error=awb-missing");
  try {
    const response = await trackDelhiveryShipment(
      environment(settings.environment), shipment.awb, shipment.provider_reference ?? undefined,
    );
    await persistDelhiveryPayload(service, response, shipment.awb);
    try { await dispatchWhatsAppBatch(5); } catch { /* Tracking data is already persisted. */ }
    revalidatePath("/admin/shipping");
    revalidatePath("/order/[token]", "page");
    redirect("/admin/shipping?saved=tracking");
  } catch (error) {
    if (isRedirect(error)) throw error;
    await service.from("shipments").update({ last_error: "Tracking refresh failed." }).eq("id", id);
    redirect("/admin/shipping?error=tracking");
  }
}

export async function cancelDelhiveryShipmentAction(form: FormData) {
  await requireStoreAdmin();
  const id = field(form, "shipmentId");
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/admin/shipping?error=shipment-id");
  const service = createServiceClient();
  if (!service) redirect("/admin/shipping?error=server-secret");
  const [{ data: shipment }, { data: settings }] = await Promise.all([
    service.from("shipments").select("id,awb,shipment_status").eq("id", id).maybeSingle(),
    service.from("shipping_settings").select("environment").eq("singleton_key", true).maybeSingle(),
  ]);
  if (!shipment?.awb || !settings) redirect("/admin/shipping?error=awb-missing");
  if (!["created", "pending", "failed"].includes(shipment.shipment_status)) {
    redirect("/admin/shipping?error=cancel-after-dispatch");
  }
  try {
    await cancelDelhiveryShipment(environment(settings.environment), shipment.awb);
    await service.from("shipments").update({
      shipment_status: "cancelled",
      cancellation_requested_at: new Date().toISOString(),
      last_error: null,
      updated_at: new Date().toISOString(),
    }).eq("id", id);
    revalidatePath("/admin/shipping");
    redirect("/admin/shipping?saved=cancelled");
  } catch (error) {
    if (isRedirect(error)) throw error;
    redirect("/admin/shipping?error=cancel");
  }
}

export async function downloadDelhiveryLabel(form: FormData) {
  await requireStoreAdmin();
  const id = field(form, "shipmentId");
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/admin/shipping?error=shipment-id");
  const service = createServiceClient();
  if (!service) redirect("/admin/shipping?error=server-secret");
  const [{ data: shipment }, { data: settings }] = await Promise.all([
    service.from("shipments").select("id,awb,label_storage_path").eq("id", id).maybeSingle(),
    service.from("shipping_settings").select("environment").eq("singleton_key", true).maybeSingle(),
  ]);
  if (!shipment?.awb || !settings) redirect("/admin/shipping?error=awb-missing");
  try {
    let path = shipment.label_storage_path;
    if (!path) {
      const bytes = await fetchDelhiveryLabel(environment(settings.environment), shipment.awb);
      path = id + "/" + shipment.awb + ".pdf";
      const { error } = await service.storage.from("shipment-labels").upload(path, bytes, {
        contentType: "application/pdf", upsert: true, cacheControl: "3600",
      });
      if (error) throw new Error("PDF label storage failed.");
      await service.from("shipments").update({ label_storage_path: path }).eq("id", id);
    }
    const { data: signed, error } = await service.storage.from("shipment-labels").createSignedUrl(path, 60);
    if (error || !signed?.signedUrl) throw new Error("Signed label link could not be created.");
    redirect(signed.signedUrl);
  } catch (error) {
    if (isRedirect(error)) throw error;
    redirect("/admin/shipping?error=label");
  }
}
