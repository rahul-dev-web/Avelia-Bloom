"use client";

import { useState, type FormEvent } from "react";
import { formatPrice } from "../lib/catalogue";

type Quote = { status: string; shippingFeePaise?: number; freeShippingMinOrderPaise?: number | null; estimatedDelivery?: string | null };

export function ProductDeliveryChecker() {
  const [pincode,setPincode]=useState("");
  const [quote,setQuote]=useState<Quote|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");

  async function check(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!/^[1-9][0-9]{5}$/.test(pincode)){setMessage("Enter a valid six-digit PIN code.");setQuote(null);return;}
    setBusy(true);setMessage("");setQuote(null);
    try{
      const response=await fetch("/api/shipping/quote/"+encodeURIComponent(pincode),{cache:"no-store"});
      const body=await response.json() as Quote;
      if(!response.ok && body.status!=="unavailable") throw new Error("PIN check could not be completed.");
      setQuote(body);
      if(body.status==="serviceable") setMessage("Delivery is available for this PIN.");
      else if(body.status==="not_serviceable") setMessage("Delivery is not available for this PIN at present.");
      else if(body.status==="check_at_checkout") setMessage("Delivery charge and availability will be confirmed at checkout for this PIN.");
      else setMessage("PIN service is temporarily unavailable. Please check at checkout.");
    }catch{setMessage("PIN service is temporarily unavailable. Please try again at checkout.");}
    finally{setBusy(false);}
  }

  return (
    <section className="product-delivery-checker" aria-labelledby="delivery-check-heading">
      <h2 id="delivery-check-heading">Delivery & returns</h2>
      <form onSubmit={check} className="product-delivery-form">
        <label htmlFor="product-delivery-pin">Check delivery by PIN code</label>
        <div><input id="product-delivery-pin" inputMode="numeric" autoComplete="postal-code" value={pincode} onChange={(event)=>setPincode(event.target.value.replace(/[^0-9]/g,"").slice(0,6))} placeholder="Enter 6-digit PIN" maxLength={6} required /><button type="submit" disabled={busy||pincode.length!==6}>{busy?"Checking…":"Check"}</button></div>
      </form>
      {message?<p className="product-delivery-message" role="status">{message}</p>:null}
      {quote?.status==="serviceable"?<p className="product-delivery-message">Delivery charge: {typeof quote.shippingFeePaise==="number"?formatPrice(quote.shippingFeePaise):"confirmed at checkout"}{quote.freeShippingMinOrderPaise?" · Free delivery above "+formatPrice(quote.freeShippingMinOrderPaise):""}</p>:null}
      <p className="product-delivery-note">Estimated delivery date is shown only when a reliable carrier estimate is available. The final delivery charge and PIN eligibility are confirmed before payment.</p>
      <p className="product-delivery-note">For damaged, defective or incorrect items, contact support before returning the product. <a href="/shipping-returns">Read the returns policy</a>.</p>
    </section>
  );
}
