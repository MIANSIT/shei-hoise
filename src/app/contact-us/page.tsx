"use client";

import ContactUSForm from "@/app/components/contactUs/ContactUsForm";
import Header from "../components/common/Header";
import Footer from "../components/common/Footer";
import { PageHero } from "../components/common/PageHero";
import { ArrowUpRight, Phone, Mail } from "lucide-react";
import Link from "next/link";
import { CONTACT_INFO } from "@/lib/store/contact";

export default function ContactUSPage() {
  return (
    <div className="flex flex-col min-h-screen">
      <Header />

      <PageHero
        eyebrow="Contact"
        title="Contact Us"
        description="Need assistance? Connect with us using any of the channels below or browse our helpful resources."
      />

      <main className="grow px-4 pb-16 md:px-8">
        {/* One card: the green contact panel and the form are joined. */}
        <div className="mx-auto grid max-w-6xl overflow-hidden rounded-3xl border border-border/60 sm:rounded-[2rem] shadow-2xl shadow-emerald-900/10 lg:grid-cols-[0.85fr_1.15fr]">
          <div className="relative flex flex-col overflow-hidden bg-linear-to-br from-emerald-600 via-emerald-700 to-emerald-900 p-6 text-white sm:p-8 md:p-12">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,.07)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,.07)_1px,transparent_1px)] bg-size-[40px_40px] mask-[radial-gradient(ellipse_at_top_left,black,transparent_75%)]" />
            <div aria-hidden="true" className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full border border-white/10" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-12 -left-0 h-48 w-48 rounded-full border border-white/10" />

            <h2 className="relative mb-3 text-2xl font-extrabold tracking-tight text-balance sm:text-3xl">
              Other Ways to Reach Us
            </h2>
            <p className="relative mb-8 text-white/80">
              Prefer calling or emailing? Our dedicated support team is ready to
              assist you with any queries or concerns.
            </p>

            <div className="relative space-y-4">
              <Link
                href={CONTACT_INFO.phoneHref}
                className="group flex items-center gap-3 rounded-2xl bg-white/10 p-3 text-white sm:gap-4 sm:p-4 ring-1 ring-white/15 transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/20 hover:text-white hover:ring-white/40 hover:shadow-lg hover:shadow-black/10"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 sm:h-12 sm:w-12">
                  <Phone className="h-5 w-5" />
                </span>
                <span className="text-base font-medium sm:text-lg">{CONTACT_INFO.phone}</span>
                <ArrowUpRight className="ml-auto hidden h-5 w-5 -translate-x-1 sm:block opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100" />
              </Link>

              <Link
                href={CONTACT_INFO.emailHref}
                className="group flex items-center gap-3 rounded-2xl bg-white/10 p-3 text-white sm:gap-4 sm:p-4 ring-1 ring-white/15 transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/20 hover:text-white hover:ring-white/40 hover:shadow-lg hover:shadow-black/10"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 sm:h-12 sm:w-12">
                  <Mail className="h-5 w-5" />
                </span>
                <span className="min-w-0 break-words text-base font-medium sm:text-lg">{CONTACT_INFO.email}</span>
                <ArrowUpRight className="ml-auto hidden h-5 w-5 shrink-0 -translate-x-1 sm:block opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100" />
              </Link>
            </div>

            <div className="relative mt-auto pt-8 sm:pt-12">
              <p className="text-5xl font-black leading-none tracking-tight sm:text-7xl">24/7</p>
              <p className="mt-2 text-lg font-semibold text-white/90">We Are Open</p>
              <p className="mt-4 text-sm text-white/70">
                We aim to respond to all inquiries
                <span className="font-bold text-white"> {CONTACT_INFO.support.responseDay}</span>
              </p>
            </div>
          </div>

          <div className="bg-card p-6 sm:p-8 md:p-12">
            <ContactUSForm
              layout="split"
              source="contact_us"
              title="Contact Our Team"
              subtitle="Have questions or need assistance? Fill out the form below, and one of our specialists will reach out promptly to guide you."
              buttonText="Submit Request"
            />
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
