import { ReactElement } from "react";

// types/content.types.ts
export interface Section {
  id: string;
  title: string;
  content: string;
  items?: string[];
}

export interface PolicySection extends Section {
  subsections?: Section[];
}

export interface Feature {
  id: string;
  icon: string | ReactElement;
  title: string;
  description: string;
}

export interface CTASectionProps {
  title: string;
  description: string;
  buttonText: string;
  /** When set, the main button links here instead of opening the contact form. */
  buttonHref?: string;
  /** Optional second action that opens the contact form, shown under the main button. */
  secondaryText?: string;
  variant?: "primary" | "secondary";
}
