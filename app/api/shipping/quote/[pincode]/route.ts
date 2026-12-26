import { NextResponse } from "next/server";
import { createServiceClient } from "../../../../../lib/supabase/service";

type Props={params:Promise<{pincode:string}>};
export const runtime="nodejs";
export const dynamic="force-dynamic";

export async function GET(_request:Request,{params}:Props){
  const {pincode}=await params;
  if(!/^[1-9][0-9]{5}$/.test(pincode)) return NextResponse.json({status:"invalid_pin"},{status:400,headers:{"Cache-Control":"no-store"}});
  const supabase=createServiceClient();
  if(!supabase) return NextResponse.json({status:"unavailable"},{status:503,headers:{"Cache-Control":"no-store"}});
  const {data,error}=await supabase.from("shipping_serviceability_rules")
    .select("pincode,is_serviceable,shipping_fee_paise,free_shipping_min_order_paise,is_active,effective_from,effective_until")
    .eq("pincode",pincode).maybeSingle();
  if(error) return NextResponse.json({status:"unavailable"},{status:503,headers:{"Cache-Control":"no-store"}});
  const now=Date.now();
  const starts=data?.effective_from?Date.parse(data.effective_from):null;
  const ends=data?.effective_until?Date.parse(data.effective_until):null;
  const inWindow=(!starts||starts<=now)&&(!ends||ends>now);
  if(!data||!data.is_active||!inWindow) return NextResponse.json({status:"check_at_checkout"},{headers:{"Cache-Control":"no-store"}});
  if(!data.is_serviceable) return NextResponse.json({status:"not_serviceable"},{headers:{"Cache-Control":"no-store"}});
  return NextResponse.json({status:"serviceable",shippingFeePaise:Number(data.shipping_fee_paise),freeShippingMinOrderPaise:data.free_shipping_min_order_paise===null?null:Number(data.free_shipping_min_order_paise),estimatedDelivery:null},{headers:{"Cache-Control":"no-store"}});
}
