"use client";

import {
  BarChart3,
  Bell,
  GitBranch,
  Wallet,
  Package,
  Users,
} from "lucide-react";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useGsapScope } from "@/lib/gsap/useGsapScope";
import { SectionEyebrow } from "./SectionEyebrow";

export default function FeaturesSection() {
  const t = useTranslation();

  const features = [
    { icon: BarChart3, title: t.landing.feature1Title, description: t.landing.feature1Desc, color: "text-chart-2", span: "lg:col-span-2" },
    { icon: Bell,     title: t.landing.feature2Title, description: t.landing.feature2Desc, color: "text-chart-5", span: "lg:col-span-2" },
    { icon: GitBranch,title: t.landing.feature3Title, description: t.landing.feature3Desc, color: "text-chart-3", span: "lg:col-span-2" },
    { icon: Wallet,   title: t.landing.feature4Title, description: t.landing.feature4Desc, color: "text-chart-4", span: "lg:col-span-2" },
    { icon: Package,  title: t.landing.feature5Title, description: t.landing.feature5Desc, color: "text-sky-300", span: "lg:col-span-2" },
    { icon: Users,    title: t.landing.feature6Title, description: t.landing.feature6Desc, color: "text-chart-2", span: "lg:col-span-2" },
  ];

  // Scroll reveal, GSAP rather than per-element whileInView: one trigger for
  // the whole section keeps the cards on a single stagger, so they read as one
  // system arriving instead of six independent fades racing each other.
  const scope = useGsapScope(({ q, root, reduced, gsap }) => {
    const targets = [...q("[data-reveal]"), ...q("[data-reveal-card]")];

    if (reduced) {
      gsap.set(targets, { opacity: 1, y: 0 });
      return;
    }

    gsap.set(targets, { opacity: 0, y: 28 });

    gsap.timeline({
      scrollTrigger: {
        trigger: root,
        // Fires when the section is a third of the way up the viewport —
        // late enough that the reader is looking at it, early enough that
        // nothing has finished animating before it is on screen.
        start: "top 70%",
        once: true,
      },
      defaults: { ease: "power3.out" },
    })
      .to(q("[data-reveal]"), { opacity: 1, y: 0, duration: 0.6, stagger: 0.1 })
      .to(
        q("[data-reveal-card]"),
        { opacity: 1, y: 0, duration: 0.55, stagger: 0.07 },
        "-=0.35",
      );
  });

  return (
    <section
      ref={scope as React.RefObject<HTMLElement>}
      id="features"
      className="relative overflow-hidden bg-brand-band px-4 py-14 text-white md:px-8 md:py-20"
    >
      <div aria-hidden="true" className="pointer-events-none absolute -top-40 left-1/2 h-96 w-3xl -translate-x-1/2 rounded-full bg-brand-glow/30 blur-3xl" />
      <div className="container relative mx-auto text-center mb-10 md:mb-12">
        <SectionEyebrow reveal dark>{t.landing.featuresEyebrow}</SectionEyebrow>
        <h2 data-reveal className="mx-auto mb-4 max-w-3xl text-3xl font-bold leading-tight md:text-5xl">
          {t.landing.featuresTitle}
        </h2>
        <p
          data-reveal
          className="text-lg md:text-xl text-white/75 max-w-2xl mx-auto"
        >
          {t.landing.featuresSubtitle}
        </p>
      </div>

      <div className="mx-auto grid max-w-7xl gap-4 md:grid-cols-2 md:gap-5 lg:grid-cols-6">
        {features.map((feature) => (
          <div
            key={feature.title}
            data-reveal-card
            className={`group relative overflow-hidden rounded-3xl border border-white/10 bg-white/5 p-6 backdrop-blur transition-all duration-300 hover:-translate-y-1 hover:border-chart-2/50 hover:bg-white/8 md:p-8 ${feature.span}`}
          >
            {/* Large faint icon in the corner: depth, not content. */}
            <feature.icon
              aria-hidden="true"
              className={`pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 opacity-[0.07] transition-opacity duration-300 group-hover:opacity-20 ${feature.color}`}
            />
            <div
              className={`relative mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/6 ring-1 ring-white/15 ${feature.color}`}
            >
              <feature.icon className="h-6 w-6" />
            </div>
            <h3 className="relative mb-2 text-lg font-semibold text-white md:text-xl">
              {feature.title}
            </h3>
            <p className="relative pr-8 text-base leading-relaxed text-white/70">
              {feature.description}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
