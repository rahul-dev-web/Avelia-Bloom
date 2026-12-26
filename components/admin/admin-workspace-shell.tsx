import Image from "next/image";
import Link from "next/link";
import type {ReactNode} from "react";
import styles from "./admin-workspace-shell.module.css";
export type AdminSection="overview"|"products"|"inventory"|"orders"|"invoices"|"shipping"|"notifications"|"customisations"|"settings";
const sections:{id:AdminSection;name:string;detail:string;href:string}[]=[
{id:"overview",name:"Overview",detail:"Store activity",href:"/admin"},
{id:"products",name:"Products",detail:"Catalogue and variants",href:"/admin/products"},
{id:"inventory",name:"Inventory",detail:"Stock and adjustments",href:"/admin/inventory"},
{id:"orders",name:"Orders",detail:"Customer purchases",href:"/admin/orders"},
{id:"invoices",name:"Invoices",detail:"Issued documents",href:"/admin/invoices"},
{id:"shipping",name:"Shipping",detail:"AWB and tracking",href:"/admin/shipping"},
{id:"notifications",name:"Notifications",detail:"WhatsApp outbox",href:"/admin/notifications"},
{id:"customisations",name:"Customisations",detail:"Briefs and quotes",href:"/admin/customisations"},
{id:"settings",name:"Store settings",detail:"Content and policies",href:"/admin/settings"}
];
export function AdminWorkspaceShell({activeSection="overview",children}:{activeSection?:AdminSection;children?:ReactNode}){
const active=sections.find(section=>section.id===activeSection)??sections[0];
return <div className={styles.frame}><aside className={styles.sidebar} aria-label="Owner workspace navigation"><Link className={styles.brand} href="/" aria-label="Avelia Bloom storefront"><Image src="/avelia-bloom-wordmark.jpg" alt="Avelia Bloom" width={240} height={56}/></Link><p className={styles.sidebarLabel}>OWNER WORKSPACE</p><nav><ul className={styles.navigation}>{sections.map(section=><li key={section.id}><Link className={section.id===activeSection?styles.currentItem:styles.navItem} href={section.href} aria-current={section.id===activeSection?"page":undefined}><strong>{section.name}</strong><small>{section.detail}</small></Link></li>)}</ul></nav><Link className={styles.storefrontLink} href="/">View storefront <span aria-hidden="true">↗</span></Link></aside><main className={styles.main}><header className={styles.topbar}><div><p className={styles.eyebrow}>AVELIA BLOOM / ADMIN</p><h1>{active.name}</h1></div><span className={styles.connectedBadge} role="status"><span className={styles.connectedDot} aria-hidden="true" />Database connected</span></header>{children??<><section className={styles.welcome} aria-labelledby="workspace-heading"><p className={styles.eyebrow}>THE OWNER DESK</p><h2 id="workspace-heading">Your store, thoughtfully managed.</h2><p>Live orders, products, inventory, invoices and communications will appear only after Supabase and owner permissions are configured and verified.</p></section><section className={styles.modules} aria-label="Admin modules">{sections.slice(1).map(section=><Link className={styles.moduleCard} href={section.href} key={section.id}><span className={styles.moduleMark} aria-hidden="true">—</span><h2>{section.name}</h2><p>{section.detail}</p><span className={styles.moduleStatus}>Planned · not active</span></Link>)}</section><p className={styles.disclaimer}>No sample business metrics or customer records are shown. Access remains blocked until server-side Supabase Auth and RLS checks are in place.</p></>}</main></div>;
}