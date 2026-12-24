import type {Metadata} from "next";
import {PhaseExperiencePage} from "../../components/phase-experiences";
export const metadata:Metadata={title:"Order tracking",description:"Avelia Bloom shipment tracking information.",robots:{index:false,follow:false}};
export default function TrackingEntryRoute(){return <PhaseExperiencePage kind="tracking"/>;}
