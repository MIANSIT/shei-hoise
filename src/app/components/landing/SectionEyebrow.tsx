interface SectionEyebrowProps {
  children: string;
  /** Marks the pill for the section's GSAP scroll reveal (sections that have one). */
  reveal?: boolean;
  /** Use on a dark background. */
  dark?: boolean;
}

/** The small pill above a landing section's heading. */
export function SectionEyebrow({ children, reveal = false, dark = false }: SectionEyebrowProps) {
  return (
    <span
      {...(reveal ? { "data-reveal": true } : {})}
      className={`mb-5 inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-semibold tracking-wide ${
        dark ? "border-white/15 bg-white/5 text-chart-2" : "border-chart-2/25 bg-chart-2/10 text-chart-2"
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-chart-2" aria-hidden="true" />
      {children}
    </span>
  );
}
