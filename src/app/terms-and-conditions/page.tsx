// app/terms-and-conditions/page.tsx
import React from "react";
import type { Metadata } from "next";
import PageHeader from "@/app/components/websiteDetialsSection/PageHeader";
import { LegalToc } from "@/app/components/websiteDetialsSection/LegalToc";
import { LegalContact } from "@/app/components/websiteDetialsSection/LegalContact";
import ContentSection from "@/app/components/websiteDetialsSection/ContentSection";
import CTASection from "@/app/components/websiteDetialsSection/CTASection";
import { Section } from "@/lib/types/content.types";
import Header from "../components/common/Header";
import Footer from "../components/common/Footer";
import { CONTACT_INFO } from "@/lib/store/contact";

const termsSections: Section[] = [
  {
    id: "agreement-terms",
    title: "Agreement to Terms",
    content:
      "By accessing and using Shei Hoise services, you acknowledge that you have read, understood, and agree to be bound by these Terms and Conditions.",
  },
  {
    id: "free-plan",
    title: "Free Plan",
    content: "Every new store starts on the Free plan:",
    items: [
      "Orders, products and customers, with the limits shown on the plans page",
      "No payment information required to start",
      "No end date, and you can stop using it at any time",
      "You move to a paid plan only when you choose one and pay for it",
    ],
  },
  {
    id: "subscription-plans",
    title: "Subscription Plans & Billing",
    content: "When you need more than the Free plan, choose a paid plan:",
    items: [
      "Monthly Plan: Flexible billing, cancel anytime",
      "Annual Plan: Cost-effective with significant savings",
      "Automatic renewal for uninterrupted service",
      "30-day notice for plan changes or price adjustments",
      "Pro-rated refunds for annual plans under specific conditions",
    ],
  },
  {
    id: "user-responsibilities",
    title: "User Responsibilities",
    content: "As a valued Shei Hoise user, you agree to:",
    items: [
      "Provide accurate and current registration information",
      "Maintain account security and confidentiality",
      "Use services in compliance with applicable laws",
      "Respect intellectual property rights",
      "Not engage in fraudulent or harmful activities",
      "Promptly update business and contact information",
    ],
  },
  {
    id: "content-ownership",
    title: "Content Ownership & Licensing",
    content:
      "You retain full ownership of your business content while granting us necessary usage rights:",
    items: [
      "You own all store content, products, and business data",
      "We require license to display and process your content",
      "License is limited to service provision purposes",
      "You are responsible for content accuracy and legality",
      "We may remove content violating our policies",
    ],
  },
  {
    id: "service-availability",
    title: "Service Availability & Support",
    content: "We are committed to providing reliable service and support:",
    items: [
      "99.9% scheduled service availability target",
      "Advance notice for planned maintenance windows",
      "24/7 monitoring and rapid incident response",
      "Comprehensive customer support during business hours",
      "Regular platform updates and feature enhancements",
    ],
  },
];

const baseUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : "http://localhost:3000");

export const metadata: Metadata = {
  title: "Terms and Conditions | Shei Hoise",
  description:
    "The terms that apply when you open and run an online store on Shei Hoise.",
  alternates: { canonical: `${baseUrl}/terms-and-conditions` },
};

export default function TermsAndConditions() {
  return (
    <div className="bg-background ">
      <Header />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <PageHeader
          title="Terms & Conditions"
          subtitle="Legal Agreement"
          description="Please read these terms carefully before using Shei Hoise services. They outline your rights and responsibilities as a valued user of our platform."
        />

        <div className="grid gap-8 lg:grid-cols-[18rem_1fr]">
          <LegalToc sections={termsSections} label="On this page" />
          <div className="space-y-6">
            {termsSections.map((section, index) => (
              <ContentSection
                key={section.id}
                section={section}
                index={index}
              />
            ))}
            <LegalContact
              title="Need Legal Assistance?"
              description="For questions about these Terms and Conditions or legal inquiries."
              extra={{
                kind: "dispute",
                label: "Dispute resolution",
                value: CONTACT_INFO.support.disputeResolution,
              }}
            />
          </div>
        </div>

        <div className="mt-10">
          <CTASection
            title="Ready to Get Started?"
            description="Start on the Free plan, with no end date and nothing to pay."
            buttonText="Open your free store"
            buttonHref="/onboarding"
            secondaryText="Have a question first? Talk to us"
            variant="primary"
          />
        </div>
      </main>
      <Footer />
    </div>
  );
}
