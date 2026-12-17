import Image from "next/image";

/**
 * A title's backdrop as a full-bleed background behind a section: the streaming-style
 * header of the dark hybrid (IDENTITY_DIRECTIONS.md, revision 2026-12-17). It breaks out of
 * the page's max-width with 100vw (the layout's main clips the overflow), sits behind the
 * section's content (the section needs `relative isolate`), and fades into the page
 * background so text stays readable in either theme. Decorative: hidden from screen readers.
 */
export function Backdrop({ src, className }: { src: string; className?: string }) {
  return (
    <div aria-hidden className={`pointer-events-none absolute left-1/2 -z-10 w-screen -translate-x-1/2 overflow-hidden ${className ?? ""}`}>
      <Image src={src} alt="" fill priority sizes="100vw" className="object-cover object-[center_25%] opacity-70" />
      <div className="absolute inset-0 bg-linear-to-b from-bg/30 via-bg/70 to-bg" />
      <div className="absolute inset-0 bg-linear-to-r from-bg/80 via-transparent to-bg/80" />
    </div>
  );
}
