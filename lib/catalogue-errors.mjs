export class CatalogueLoadError extends Error {
  constructor() {
    super("The catalogue is temporarily unavailable.");
    this.name = "CatalogueLoadError";
    this.code = "CATALOGUE_UNAVAILABLE";
  }
}

export function getCatalogueQueryFailures(results) {
  return Object.entries(results).flatMap(([query, result]) => {
    if (!result || result.error || !Array.isArray(result.data)) {
      return [{ query, error: result?.error ?? null }];
    }
    return [];
  });
}
