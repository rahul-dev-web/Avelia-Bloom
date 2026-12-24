import type {Metadata} from "next";
import {PhaseExperiencePage} from "../../components/phase-experiences";
export const metadata:Metadata={title:"Help and support",description:"Avelia Bloom customer help and support information."};
export default function SupportPage(){return <PhaseExperiencePage kind="support"/>;}
