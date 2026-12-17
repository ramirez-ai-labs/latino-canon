import { CollectionTiles } from "@/components/CollectionTiles";
import { listCollections } from "@/lib/api";

export const metadata = { title: "Collections" };
export const dynamic = "force-dynamic";

// The nav's Collections link used to be /#collections, a scroll to the home page's tiles,
// and /collections itself was a 404 (found 2026-12-17). This is the page it points to now.
export default async function CollectionsPage() {
  const { collections } = await listCollections().catch(() => ({ collections: [] }));
  return (
    <>
      <section className="mb-8">
        <h1 className="mb-1 text-2xl font-bold tracking-tight sm:text-3xl">Collections</h1>
        <p className="text-muted">Shortlists to start from. Every title is also in search.</p>
      </section>
      <CollectionTiles collections={collections} />
    </>
  );
}
