export declare class CatalogueLoadError extends Error {
  readonly code: "CATALOGUE_UNAVAILABLE";
  constructor();
}

export interface CatalogueQueryResult {
  data: unknown;
  error: unknown;
}

export declare function getCatalogueQueryFailures(
  results: Record<string, CatalogueQueryResult | null | undefined>,
): Array<{ query: string; error: unknown }>;
