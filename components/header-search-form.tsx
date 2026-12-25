export function HeaderSearchForm({ inputId, className = "" }: { inputId: string; className?: string }) {
  return (
    <form className={["header-search", className].filter(Boolean).join(" ")} action="/shop" role="search" aria-label="Search Avelia Bloom">
      <label className="sr-only" htmlFor={inputId}>Search products</label>
      <input
        id={inputId}
        type="search"
        name="q"
        placeholder="Search the edit"
        autoComplete="off"
      />
      <button type="submit" aria-label="Submit product search">
        <span aria-hidden="true">⌕</span>
      </button>
    </form>
  );
}
