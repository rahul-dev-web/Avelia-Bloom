import type {Metadata} from "next";
import {PhaseExperiencePage} from "../../components/phase-experiences";
export const metadata:Metadata={title:"Privacy information",description:"Avelia Bloom privacy information status.",robots:{index:false,follow:false}};
export default function PrivacyPage(){return <PhaseExperiencePage kind="privacy"/>;}
