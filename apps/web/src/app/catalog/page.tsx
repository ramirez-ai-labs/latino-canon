import { permanentRedirect } from "next/navigation";

// /catalog was a second copy of browsing on /search: the same titles, filters and sort, with
// Previous/Next links that dropped the filters (found 2026-12-17). /search with no query is
// the full catalog, so old /catalog links land there with their filters kept.
export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    for (const value of Array.isArray(v) ? v : v != null ? [v] : []) qs.append(k, value);
  }
  const query = qs.toString();
  permanentRedirect(query ? `/search?${query}` : "/search");
}
