import React from "react";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import type { Section } from "@/lib/types/content.types";

interface LegalTocProps {
  sections: readonly Section[];
  label: string;
}

/** Sticky "on this page" list beside a legal document. */
export function LegalToc({ sections, label }: LegalTocProps) {
  return (
    <nav aria-label={label} className="hidden lg:block">
      <div className="sticky top-24 space-y-4">
        <div className="rounded-3xl border border-border/70 bg-card p-5 shadow-sm">
          <p className="mb-3 px-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            {label}
          </p>
          <ol className="space-y-1">
            {sections.map((section, index) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="flex items-center gap-3 rounded-xl px-2 py-2 text-sm text-muted-foreground transition-colors hover:bg-chart-2/10 hover:text-chart-2"
                >
                  <span className="text-xs font-bold text-chart-2">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="leading-snug">{section.title}</span>
                </a>
              </li>
            ))}
          </ol>
        </div>
        <div className="rounded-3xl bg-linear-to-br from-emerald-500 to-emerald-800 p-5 text-white shadow-lg shadow-chart-2/20">
          <MessageCircle className="mb-3 h-6 w-6" />
          <p className="font-semibold">Still have a question?</p>
          <p className="mt-1 text-sm text-white/85">
            Ask us and we will answer in plain words.
          </p>
          <Link
            href="/contact-us"
            className="mt-4 inline-flex rounded-full bg-white px-4 py-2 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
          >
            Contact us
          </Link>
        </div>
      </div>
    </nav>
  );
}
