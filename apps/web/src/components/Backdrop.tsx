import Image from "next/image";

/**
 * A title's backdrop as a full-bleed background behind a section: the streaming-style
 * header of the dark hybrid (IDENTITY_DIRECTIONS.md, revision 2026-12-17). It breaks out of
 * the page's max-width with 100vw (the layout's main clips the overflow), sits behind the
 * section's content (the section needs `relative isolate`), and fades into the page
 * background so text stays readable in either theme. Decorative: hidden from screen readers.
 *
 * `billboard` is the home page's featured title: the image at full strength on the right,
 * darkened on the left where the text sits, the way streaming home pages do it. `header`
 * (title pages) dims the whole image, since the poster and details panel sit over it.
 */
export function Backdrop({
  src,
  className,
  variant = "header",
}: {
  src: string;
  className?: string;
  variant?: "header" | "billboard";
}) {
  return (
    <div aria-hidden className={`pointer-events-none absolute left-1/2 -z-10 w-screen -translate-x-1/2 overflow-hidden ${className ?? ""}`}>
      {variant === "billboard" ? (
        <>
          <Image src={src} alt="" fill priority sizes="100vw" className="object-cover object-[center_20%]" />
          {/* Netflix's vignette: dark on the left under the text, clear art on the right,
              then a fade into the page where the first row overlaps. */}
          <div className="absolute inset-0 bg-linear-to-r from-bg/95 via-bg/45 to-transparent to-70%" />
          <div className="absolute inset-0 bg-linear-to-b from-transparent from-55% to-bg" />
        </>
      ) : (
        <>
          <Image src={src} alt="" fill priority sizes="100vw" className="object-cover object-[center_25%] opacity-70" />
          <div className="absolute inset-0 bg-linear-to-b from-bg/30 via-bg/70 to-bg" />
          <div className="absolute inset-0 bg-linear-to-r from-bg/80 via-transparent to-bg/80" />
        </>
      )}
    </div>
  );
}
