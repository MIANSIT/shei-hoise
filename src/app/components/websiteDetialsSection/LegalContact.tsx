import React from "react";
import Link from "next/link";
import { Clock, Mail, MapPin, Phone, Scale, type LucideIcon } from "lucide-react";
import { CONTACT_INFO } from "@/lib/store/contact";

interface LegalContactProps {
  title: string;
  description: string;
  /** Last row: how fast we answer, or how disputes are settled. */
  extra: { kind: "response" | "dispute"; label: string; value: string };
}

interface Row {
  Icon: LucideIcon;
  label: string;
  value: string;
  href?: string;
}

/** Green contact panel that closes a legal page. */
export function LegalContact({ title, description, extra }: LegalContactProps) {
  const rows: Row[] = [
    { Icon: Mail, label: "Email", value: CONTACT_INFO.email, href: CONTACT_INFO.emailHref },
    { Icon: Phone, label: "Phone", value: CONTACT_INFO.phone, href: CONTACT_INFO.phoneHref },
    { Icon: MapPin, label: "Address", value: CONTACT_INFO.address },
    { Icon: extra.kind === "response" ? Clock : Scale, label: extra.label, value: extra.value },
  ];

  return (
    <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-emerald-500 via-chart-2 to-emerald-800 p-6 text-white shadow-xl shadow-chart-2/20 md:p-10">
      <div aria-hidden="true" className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
      <h2 className="relative text-2xl font-bold tracking-tight md:text-3xl">{title}</h2>
      <p className="relative mt-2 max-w-xl text-white/85">{description}</p>
      <div className="relative mt-6 grid gap-3 sm:grid-cols-2">
        {rows.map(({ Icon, label, value, href }) => {
          const body = (
            <>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <Icon className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs uppercase tracking-wider text-white/70">{label}</span>
                <span className="block break-words text-sm font-semibold">{value}</span>
              </span>
            </>
          );
          const cls = "flex items-center gap-3 rounded-2xl bg-white/10 p-4 ring-1 ring-white/15";
          return href ? (
            <Link key={label} href={href} className={`${cls} text-white transition-colors hover:bg-white/20 hover:text-white`}>
              {body}
            </Link>
          ) : (
            <div key={label} className={cls}>
              {body}
            </div>
          );
        })}
      </div>
    </section>
  );
}
