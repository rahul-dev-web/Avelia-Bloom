import type {Metadata} from "next";
import {PhaseExperiencePage} from "../../components/phase-experiences";
export const metadata:Metadata={title:"Purchase terms",description:"Avelia Bloom purchase terms status.",robots:{index:false,follow:false}};
export default function TermsPage(){return <PhaseExperiencePage kind="terms"/>;}
