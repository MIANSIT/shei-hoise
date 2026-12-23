// components/sections/CTASection.tsx
"use client";
import React from "react";
import Link from "next/link";
import { CTASectionProps } from "@/lib/types/content.types";
import { useState } from "react";
import Modal from "@/app/components/common/Modal";
import ContactUSForm from "@/app/components/contactUs/ContactUsForm";

const CTASection: React.FC<CTASectionProps> = ({
  title,
  description,
  buttonText,
  buttonHref,
  secondaryText,
  variant = "primary",
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const isPrimary = variant === "primary";

  // Background + text combos
  const containerClass = isPrimary
    ? "bg-linear-to-br from-emerald-600 via-emerald-700 to-emerald-900 text-white"
    : "bg-accent text-accent-foreground border border-border";

  // Button styling
  const buttonClass = isPrimary
    ? "bg-white text-emerald-800 hover:text-emerald-800 hover:shadow-xl hover:scale-105"
    : "bg-primary text-primary-foreground hover:text-primary-foreground hover:shadow-xl hover:scale-105";
  const buttonBase = `inline-flex items-center px-10 py-4 rounded-full font-bold text-lg transition-all duration-300 ${buttonClass}`;

  return (
    <>
      <section
        className={`rounded-3xl p-10 md:p-14 text-center mb-12 shadow-2xl shadow-emerald-900/20 ${containerClass}`}
      >
        <h2 className="text-3xl md:text-4xl font-bold mb-5">{title}</h2>

        <p
          className={`text-xl mb-8 max-w-2xl mx-auto ${
            isPrimary ? "text-white/80" : "text-foreground/70"
          }`}
        >
          {description}
        </p>

        {buttonHref ? (
          <Link href={buttonHref} className={buttonBase}>
            {buttonText}
            <svg
              className="w-5 h-5 ml-3"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M13 7l5 5m0 0l-5 5m5-5H6"
              />
            </svg>
          </Link>
        ) : (
          <button onClick={() => setIsModalOpen(true)} className={buttonBase}>
            {buttonText}
            <svg
              className="w-5 h-5 ml-3"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M13 7l5 5m0 0l-5 5m5-5H6"
              />
            </svg>
          </button>
        )}
        {buttonHref && secondaryText && (
          <div className="mt-5">
            <button
              onClick={() => setIsModalOpen(true)}
              className={`text-sm font-semibold underline underline-offset-4 ${isPrimary ? "text-white/90 hover:text-white" : "text-foreground/80 hover:text-foreground"}`}
            >
              {secondaryText}
            </button>
          </div>
        )}
      </section>

      {/* Modal */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)}>
        <ContactUSForm
          source="demo_request"
          title="Request For Your Free Demo"
          subtitle="Fill out the form and one of our specialists will reach out to you shortly."
          buttonText="Demo Request"
          onSuccessClose={() => setIsModalOpen(false)}
        />
      </Modal>
    </>
  );
};

export default CTASection;
