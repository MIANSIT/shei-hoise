import { SectionEyebrow } from "@/app/components/landing/SectionEyebrow";

interface PageHeroProps {
  /** Small label above the title. */
  eyebrow: string;
  title: string;
  description: string;
}

/** The top band of an inner page: brand glow, grid, label, big title and one line under it. */
export function PageHero({ eyebrow, title, description }: PageHeroProps) {
  return (
    <section className="relative overflow-hidden px-4 pt-14 pb-10 text-center md:px-8 md:pt-20 md:pb-14">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -top-40 left-1/2 h-96 w-3xl -translate-x-1/2 rounded-full bg-chart-2/15 blur-3xl" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-size-[48px_48px] opacity-40 mask-[radial-gradient(ellipse_at_top,black,transparent_70%)]" />
      </div>
      <SectionEyebrow>{eyebrow}</SectionEyebrow>
      <h1 className="mx-auto max-w-3xl text-4xl font-extrabold leading-[1.1] tracking-tight md:text-6xl">{title}</h1>
      <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground md:text-xl">{description}</p>
    </section>
  );
}
