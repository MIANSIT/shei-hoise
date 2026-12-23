// components/sections/ContentSection.tsx
import React from "react";
import { Check } from "lucide-react";
import { Section } from "@/lib/types/content.types";

interface ContentSectionProps {
  section: Section;
  index: number;
  showNumber?: boolean;
}

const ContentSection: React.FC<ContentSectionProps> = ({
  section,
  index,
  showNumber = true,
}) => {
  return (
    <section
      id={section.id}
      className="scroll-mt-24 rounded-3xl border border-border/70 bg-card p-6 shadow-sm transition-shadow duration-300 hover:shadow-lg hover:shadow-chart-2/5 md:p-8"
    >
      <div className="mb-4 flex items-center gap-4">
        {showNumber && (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-chart-2/10 text-sm font-bold text-chart-2 ring-1 ring-chart-2/25">
            {String(index + 1).padStart(2, "0")}
          </span>
        )}
        <h2 className="text-xl font-bold tracking-tight md:text-2xl">{section.title}</h2>
      </div>

      <p className="mb-5 leading-relaxed text-muted-foreground">{section.content}</p>

      {section.items && section.items.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {section.items.map((item) => (
            <li key={item} className="flex items-start gap-3 rounded-xl bg-muted/50 p-3.5">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-chart-2/15 text-chart-2">
                <Check className="h-3 w-3" strokeWidth={3} />
              </span>
              <span className="text-sm leading-relaxed">{item}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default ContentSection;
