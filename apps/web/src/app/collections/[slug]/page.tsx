import { notFound } from "next/navigation";
import { TitleCard } from "@/components/TitleCard";
import { getCollection } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function CollectionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const collection = await getCollection(slug).catch(() => null);
  if (!collection) notFound();

  return (
    <>
      <section className="mb-8">
        <h1 className="mb-1 text-2xl font-bold tracking-tight sm:text-3xl">
          <span className="italic text-accent">
            {collection.title}
          </span>
        </h1>
        <p className="text-muted">{collection.description}</p>
      </section>

      {/* A grid, not CSS columns: columns read down each column, so a ranked list's second
          title sat under the first instead of beside it. */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {collection.items.map((t, i) => (
          <div key={t.id} style={{ animation: `slide-in-up 0.5s ease-out ${Math.min(i, 12) * 40}ms both` }}>
            <TitleCard title={t} />
          </div>
        ))}
      </div>
    </>
  );
}
