import Link from "next/link";
import {SiteFooter} from "../components/site-footer";
import {SiteHeader} from "../components/site-header";
export default function NotFound(){return <div className="site-shell"><SiteHeader/><main className="content-main"><header className="content-hero"><p className="eyebrow">Not found</p><h1>This page is not here.</h1><p>The link may be incomplete or the page may have moved.</p><Link className="button button-dark" href="/">Back to Avelia Bloom</Link></header></main><SiteFooter/></div>;}
