import type {MetadataRoute} from "next";
import {collectionDefinitions} from "../lib/catalogue";
export default function sitemap():MetadataRoute.Sitemap{
const siteUrl=process.env.NEXT_PUBLIC_SITE_URL;
if(!siteUrl)return [];
const routes=["","/shop","/about","/gifting","/faqs","/shipping-returns","/contact","/customise","/support"];
const now=new Date();
return [...routes.map(route=>({url:new URL(route,siteUrl).toString(),lastModified:now,changeFrequency:route===""?"weekly" as const:"monthly" as const,priority:route===""?1:.6})),...collectionDefinitions.filter(item=>item.kind==="products").map(collection=>({url:new URL("/collections/"+collection.slug,siteUrl).toString(),lastModified:now,changeFrequency:"weekly" as const,priority:.7}))];
}
