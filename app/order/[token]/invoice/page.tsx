import type {Metadata} from "next";
import {PhaseExperiencePage} from "../../../../components/phase-experiences";
type Props={params:Promise<{token:string}>};
export const metadata:Metadata={title:"Order invoice",description:"Secure invoice access for Avelia Bloom orders.",robots:{index:false,follow:false}};
export default async function OrderInvoiceRoute({params}:Props){await params;return <PhaseExperiencePage kind="invoice"/>;}
