import type {Metadata} from "next";
import {PhaseExperiencePage} from "../../../components/phase-experiences";
type Props={params:Promise<{token:string}>};
export const metadata:Metadata={title:"Shipment tracking",description:"Secure shipment tracking for Avelia Bloom orders.",robots:{index:false,follow:false}};
export default async function TrackingRoute({params}:Props){await params;return <PhaseExperiencePage kind="tracking"/>;}
