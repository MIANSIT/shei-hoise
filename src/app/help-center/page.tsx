"use client";

import Header from "../components/common/Header";
import Footer from "../components/common/Footer";
import { PageHero } from "../components/common/PageHero";
import { Phone, Mail, MapPin, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { CONTACT_INFO } from "@/lib/store/contact";
import BusinessHours from "@/app/components/contactUs/BusinessHours";

const TILE =
  "group relative flex flex-col gap-4 rounded-3xl border border-border/70 bg-card p-6 text-foreground transition-all duration-200 hover:-translate-y-1 hover:border-chart-2/50 hover:text-foreground hover:shadow-xl hover:shadow-chart-2/5";
const TILE_ICON =
  "flex h-12 w-12 items-center justify-center rounded-2xl bg-chart-2/10 text-chart-2 transition-colors duration-200 group-hover:bg-chart-2 group-hover:text-background";

export default function HelpCenterPage() {
  return (
    <div className="flex flex-col min-h-screen">
      <Header />

      <PageHero
        eyebrow="Help"
        title="Help Center"
        description="We’re here to help you. Reach out through any of the channels below or explore our resources."
      />

      <section className="mx-auto w-full max-w-7xl space-y-6 px-4 pb-16 md:px-8">
        {/* Three ways to reach us */}
        <div className="grid gap-4 md:grid-cols-3">
          <Link href={CONTACT_INFO.phoneHref} className={TILE}>
            <span className={TILE_ICON}>
              <Phone className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-lg font-semibold">Phone</span>
              <span className="text-muted-foreground">{CONTACT_INFO.phone}</span>
            </span>
            <ArrowUpRight className="absolute top-6 right-6 h-5 w-5 -translate-x-1 translate-y-1 text-chart-2 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:translate-y-0 group-hover:opacity-100" />
          </Link>

          <Link href={CONTACT_INFO.emailHref} className={TILE}>
            <span className={TILE_ICON}>
              <Mail className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-lg font-semibold">Email</span>
              <span className="break-all text-muted-foreground">{CONTACT_INFO.email}</span>
            </span>
            <ArrowUpRight className="absolute top-6 right-6 h-5 w-5 -translate-x-1 translate-y-1 text-chart-2 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:translate-y-0 group-hover:opacity-100" />
          </Link>

          <div className={TILE}>
            <span className={TILE_ICON}>
              <MapPin className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-lg font-semibold">Address</span>
              <span className="text-muted-foreground">{CONTACT_INFO.address}</span>
            </span>
          </div>
        </div>

        {/* Hours + map */}
        <div className="grid items-stretch gap-6 lg:grid-cols-[1fr_1.6fr]">
          <div className="relative flex flex-col overflow-hidden rounded-3xl bg-linear-to-br from-emerald-600 via-emerald-700 to-emerald-900 p-6 text-white shadow-2xl shadow-emerald-900/20 md:p-8">
            <div aria-hidden="true" className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
            <div className="relative">
              <BusinessHours businessHours={CONTACT_INFO.businessHours} inverted />
            </div>
            <div className="relative mt-auto pt-8">
              <p className="mb-4 text-white/80">Can’t find what you need? Send us a message and we will get back to you.</p>
              <Link
                href="/contact-us"
                className="inline-flex items-center gap-2 rounded-full bg-white px-8 py-3 font-semibold text-emerald-800 shadow-lg transition-all hover:-translate-y-0.5 hover:bg-white/90 hover:text-emerald-800"
              >
                Contact Us
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="min-h-96 w-full overflow-hidden rounded-3xl border border-border/70">
            <iframe
              src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d1130.1391971382473!2d90.38423166963015!3d23.794746225771597!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3755c761c206d7e5%3A0xf2cea179c77992bf!2sMIANS%20-%20IT%20FARM%20AND%20EVENT%20MANAGEMENT%20COMPANY!5e1!3m2!1sen!2sbd!4v1765372179308!5m2!1sen!2sbd"
              width="100%"
              height="100%"
              style={{ border: 0, minHeight: "24rem" }}
              loading="lazy"
              allowFullScreen
              referrerPolicy="no-referrer-when-downgrade"
              title="Map of our office"
            />
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
