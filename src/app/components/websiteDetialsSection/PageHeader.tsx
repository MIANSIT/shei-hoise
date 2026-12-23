// components/sections/PageHeader.tsx
import React from "react";

interface PageHeaderProps {
  title: string;
  subtitle?: string | React.ReactNode; // allow JSX now
  description?: string;
  centered?: boolean;
}

const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  description,
  centered = true,
}) => {
  const containerClass = centered ? "text-center" : "text-left";

  return (
    <div className={`relative mb-8 ${containerClass}`}>
      <div aria-hidden="true" className="pointer-events-none absolute -top-24 left-1/2 -z-10 h-64 w-xl -translate-x-1/2 rounded-full bg-chart-2/15 blur-3xl" />
      {subtitle && (
        <div className="inline-flex items-center rounded-full border border-chart-2/25 bg-chart-2/10 px-4 py-1.5 text-chart-2 mb-6">
          <span className="text-sm font-semibold">{subtitle}</span>
        </div>
      )}
      <h1 className="mx-auto max-w-3xl text-4xl md:text-6xl font-extrabold tracking-tight mb-4 leading-[1.1]">
        {title}
      </h1>
      {description && (
        <p className="text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
          {description}
        </p>
      )}
    </div>
  );
};

export default PageHeader;
