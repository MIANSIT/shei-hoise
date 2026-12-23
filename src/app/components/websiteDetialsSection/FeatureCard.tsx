// components/cards/FeatureCard.tsx
import React from "react";
import { Feature } from "@/lib/types/content.types";

interface FeatureCardProps {
  feature: Feature;
}

const FeatureCard: React.FC<FeatureCardProps> = ({ feature }) => {
  return (
    <div className="bg-card rounded-3xl border border-border/70 p-7 transition-all duration-300 group hover:-translate-y-1 hover:border-chart-2/50 hover:shadow-xl hover:shadow-chart-2/5">
      <div className="w-14 h-14 bg-chart-2/10 ring-1 ring-chart-2/20 rounded-2xl flex items-center justify-center mb-5">
        <div className="text-chart-2">{feature.icon}</div>
      </div>
      <h3 className="text-xl font-bold text-card-foreground mb-3 transition-colors duration-200">
        {feature.title}
      </h3>
      <p className="text-muted-foreground leading-relaxed">
        {feature.description}
      </p>
    </div>
  );
};

export default FeatureCard;
