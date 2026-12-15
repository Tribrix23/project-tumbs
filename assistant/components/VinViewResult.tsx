// Small application-owned outcome, published from the same current response
// that renders the view. No scraping of table text or screenshots is needed.
export function VinViewResult({ loading, error, count }: { loading: boolean; error?: string | null; count?: number | null }) {
  const state = error ? "error" : loading ? "loading" : count == null ? "unavailable" : count === 0 ? "empty" : "ready";
  return <output hidden data-vin-view-result={JSON.stringify({ state, count: count ?? null })} />;
}
