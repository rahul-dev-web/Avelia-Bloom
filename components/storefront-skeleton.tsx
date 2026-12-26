export function StorefrontSkeleton({title="Loading page"}:{title?:string}){
  return <main className="storefront-skeleton page-width" aria-busy="true" aria-label={title}>
    <div className="skeleton-line skeleton-line-short"/><div className="skeleton-line skeleton-line-title"/><div className="skeleton-line skeleton-line-copy"/>
    <div className="skeleton-grid"><div className="skeleton-card"><span/></div><div className="skeleton-card"><span/></div><div className="skeleton-card"><span/></div></div>
    <span className="sr-only">{title}…</span>
  </main>;
}
