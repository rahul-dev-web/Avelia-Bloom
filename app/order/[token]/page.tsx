import type {Metadata} from "next";
import {PhaseExperiencePage} from "../../../components/phase-experiences";
type Props={params:Promise<{token:string}>};
export const metadata:Metadata={title:"Order status",description:"Secure order status for Avelia Bloom customers.",robots:{index:false,follow:false}};
export default async function OrderStatusRoute({params}:Props){await params;return <PhaseExperiencePage kind="order"/>;}
