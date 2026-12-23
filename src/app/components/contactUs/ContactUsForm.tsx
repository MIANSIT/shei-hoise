"use client";

import React, { useState, useEffect } from "react";
import {
  createContactUS,
  ContactUSPayload,
} from "@/lib/queries/contactUS/contactUs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useSheiNotification } from "@/lib/hook/useSheiNotification";
import SuccessModal from "@/app/components/contactUs/SuccessModal";

interface ContactUSFormProps {
  source?: string;
  title?: string;
  subtitle?: string;
  buttonText?: string;
  /** "split" is the wide, left-aligned version for the Contact page; "stack" is the narrow one for dialogs. */
  layout?: "stack" | "split";
  /** Called when the visitor closes the "message sent" dialog, so a pop-up holding this form can close too. */
  onSuccessClose?: () => void;
}

const FIELD =
  "h-12 rounded-xl border-transparent bg-muted/50 text-base focus-visible:border-chart-2 focus-visible:ring-chart-2/25";

const blockedEmailKeywords = [
  "example",
  "test",
  "demo",
  "sample",
  "email",
  "abc",
  "xxx",
];

const isValidEmail = (email: string) => {
  const basicRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!basicRegex.test(email)) return false;

  const localPart = email.split("@")[0].toLowerCase();
  return !blockedEmailKeywords.some((word) => localPart.includes(word));
};

const isValidPhone = (phone: string) => {
  const cleaned = phone.replace(/[\s\-()]/g, "");
  if (!/^\d{11}$/.test(cleaned)) return false;
  if (/^0+$/.test(cleaned)) return false;
  return true;
};

export default function ContactUSForm({
  source = "demo_request",
  title = "Request a Demo",
  subtitle = "Fill out the form below and we will get back to you shortly.",
  buttonText = "Request Demo",
  layout = "stack",
  onSuccessClose,
}: ContactUSFormProps) {
  const split = layout === "split";
  const [form, setForm] = useState<ContactUSPayload>({
    full_name: "",
    email: "",
    company_name: "",
    phone_number: "",
    message: "",
    source,
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const { error } = useSheiNotification();

  useEffect(() => {
    setForm((prev) => ({ ...prev, source }));
  }, [source]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const validateForm = () => {
    const newErrors: Record<string, string> = {};
    if (!isValidEmail(form.email))
      newErrors.email = "Please enter a valid business email address.";
    if (!isValidPhone(form.phone_number))
      newErrors.phone_number = "Please enter a valid 11-digit phone number.";
    if (form.full_name.trim().length < 3)
      newErrors.full_name = "Full name must be at least 3 characters.";
    if (form.company_name.trim().length < 2)
      newErrors.company_name = "Company name is required.";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setLoading(true);
    try {
      await createContactUS(form);
      setSuccessOpen(true);
      setForm({
        full_name: "",
        email: "",
        company_name: "",
        phone_number: "",
        message: "",
        source,
      });
    } catch (err) {
      console.error(err);
      error("Failed to submit form.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={split ? "w-full" : "w-full max-w-lg mx-auto"}>
      <SuccessModal
        open={successOpen}
        onClose={() => {
          setSuccessOpen(false);
          onSuccessClose?.();
        }}
      />

      <h2
        className={
          split
            ? "mb-2 text-3xl font-extrabold tracking-tight"
            : "text-xl sm:text-2xl font-bold text-center mb-4 sm:mb-6"
        }
      >
        {title}
      </h2>
      <p
        className={
          split
            ? "mb-8 text-muted-foreground"
            : "text-center text-gray-500 mb-6 sm:mb-8 text-sm sm:text-base"
        }
      >
        {subtitle}
      </p>

      <form
        onSubmit={handleSubmit}
        className={split ? "grid gap-5 sm:grid-cols-2" : "space-y-4 sm:space-y-5"}
      >
        <div>
          <label className="block font-semibold text-sm mb-1.5">Full Name</label>
          <Input
            className={FIELD}
            name="full_name"
            value={form.full_name}
            onChange={handleChange}
            placeholder="John Doe"
          />
          {errors.full_name && (
            <p className="text-red-500 text-xs mt-1">{errors.full_name}</p>
          )}
        </div>

        <div>
          <label className="block font-semibold text-sm mb-1.5">Email</label>
          <Input
            className={FIELD}
            type="email"
            name="email"
            value={form.email}
            onChange={handleChange}
            placeholder="xxx@xxxx.com"
          />
          {errors.email && (
            <p className="text-red-500 text-xs mt-1">{errors.email}</p>
          )}
        </div>

        <div>
          <label className="block font-semibold text-sm mb-1.5">Phone Number</label>
          <Input
            className={FIELD}
            type="tel"
            name="phone_number"
            value={form.phone_number}
            onChange={handleChange}
            onKeyDown={(e) => {
              if (
                !/^\d$/.test(e.key) &&
                ![
                  "Backspace",
                  "Delete",
                  "ArrowLeft",
                  "ArrowRight",
                  "Tab",
                ].includes(e.key)
              ) {
                e.preventDefault();
              }
            }}
            placeholder="01XXXXXXXXX"
            maxLength={12}
          />
          {errors.phone_number && (
            <p className="text-red-500 text-xs mt-1">{errors.phone_number}</p>
          )}
        </div>

        <div>
          <label className="block font-semibold text-sm mb-1.5">Company Name</label>
          <Input
            className={FIELD}
            name="company_name"
            value={form.company_name}
            onChange={handleChange}
            placeholder="Acme Corp"
          />
          {errors.company_name && (
            <p className="text-red-500 text-xs mt-1">{errors.company_name}</p>
          )}
        </div>

        <div className="sm:col-span-2">
          <label className="block font-semibold text-sm mb-1.5">Message</label>
          <Textarea
            className="min-h-32 rounded-xl border-transparent bg-muted/50 text-base focus-visible:border-chart-2 focus-visible:ring-chart-2/25"
            name="message"
            value={form.message}
            onChange={handleChange}
            placeholder="Your message..."
          />
        </div>

        <Button
          type="submit"
          disabled={loading}
          className="w-full h-12 rounded-xl text-base sm:col-span-2"
          variant="greenish"
        >
          {loading ? "Submitting..." : buttonText}
        </Button>
      </form>
    </div>
  );
}
