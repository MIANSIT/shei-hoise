"use client";

import Link from "next/link";
import { ArrowRight, Check, X } from "lucide-react";
import { useTranslation } from "@/lib/hook/useTranslation";
import { SectionEyebrow } from "@/app/components/landing/SectionEyebrow";

const SIGN_UP_HREF = "/onboarding";

/** The page for people who sell through a Facebook page: their problems, what the store changes, and how to start. */
export function FacebookSellersContent() {
  const t = useTranslation();
  const text = t.facebookSellers;

  const problems = [text.problem1, text.problem2, text.problem3];
  const solutions = [text.solution1, text.solution2, text.solution3];
  const steps = [
    { title: text.step1Title, description: text.step1Desc },
    { title: text.step2Title, description: text.step2Desc },
    { title: text.step3Title, description: text.step3Desc },
  ];

  const startButton = (
    <Link
      href={SIGN_UP_HREF}
      className="inline-flex items-center justify-center gap-2 rounded-full bg-chart-2 px-8 py-4 text-base font-semibold text-background shadow-lg shadow-chart-2/30 hover:bg-chart-2/90"
    >
      {t.landing.startFree}
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  );

  return (
    <>
      <section className="mx-auto max-w-4xl px-4 py-14 text-center md:py-20">
        <SectionEyebrow>{text.eyebrow}</SectionEyebrow>
        <h1 className="mb-5 text-4xl font-extrabold tracking-tight text-foreground md:text-6xl">{text.title}</h1>
        <p className="mx-auto mb-8 max-w-2xl text-lg text-muted-foreground md:text-xl">{text.intro}</p>
        {startButton}
      </section>

      <section className="mx-auto grid max-w-5xl gap-4 px-4 pb-14 md:grid-cols-2 md:gap-5 md:pb-20">
        <div className="rounded-3xl border border-border/70 bg-card p-6 md:p-8">
          <h2 className="mb-5 text-2xl font-bold text-foreground">{text.problemTitle}</h2>
          <ul className="space-y-3">
            {problems.map((problem) => (
              <li key={problem} className="flex items-start gap-3 text-muted-foreground">
                <X className="mt-1 h-4 w-4 shrink-0 text-rose-500" aria-hidden="true" />
                {problem}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-3xl border border-chart-2/30 bg-chart-2/5 p-6 md:p-8">
          <h2 className="mb-5 text-2xl font-bold text-foreground">{text.solutionTitle}</h2>
          <ul className="space-y-3">
            {solutions.map((solution) => (
              <li key={solution} className="flex items-start gap-3 text-foreground">
                <Check className="mt-1 h-4 w-4 shrink-0 text-chart-2" aria-hidden="true" />
                {solution}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 pb-6 text-center">
        <h2 className="mb-8 text-3xl font-extrabold tracking-tight text-foreground md:text-4xl">{text.stepsTitle}</h2>
        <ol className="mb-8 grid gap-4 text-left md:grid-cols-3 md:gap-5">
          {steps.map((step, index) => (
            <li key={step.title} className="rounded-3xl border border-border/70 bg-card p-6">
              <span className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-chart-2/10 font-bold text-chart-2" aria-hidden="true">
                {index + 1}
              </span>
              <h3 className="mb-2 text-lg font-semibold text-foreground">{step.title}</h3>
              <p className="text-muted-foreground">{step.description}</p>
            </li>
          ))}
        </ol>
        {startButton}
      </section>
    </>
  );
}
