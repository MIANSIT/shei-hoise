"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { useTranslation } from "@/lib/hook/useTranslation";

interface DnsGuideProps {
  /** The saved domain, or null before one is saved. */
  domain: string | null;
  /** The IP the A record must point at. */
  serverIp: string;
}

interface DnsRecord {
  type: string;
  host: string;
  value: string;
}

/** Step-by-step Advanced DNS instructions, with the exact records to add for this shop's domain. */
export function DnsGuide({ domain, serverIp }: DnsGuideProps) {
  const t = useTranslation();
  const g = t.customDomain.guide;
  const [copied, setCopied] = useState<string | null>(null);

  const records: DnsRecord[] = domain
    ? [
        { type: "A", host: "@", value: serverIp },
        { type: "CNAME", host: "www", value: domain },
      ]
    : [];

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
      setTimeout(() => setCopied((current) => (current === value ? null : current)), 1500);
    } catch {
      // Clipboard blocked: the value is on screen to copy by hand.
    }
  };

  const steps = [g.step1, g.step2, g.step3, g.step4, g.step5];

  return (
    <section className="rounded-xl border border-border bg-card p-5 space-y-4" aria-labelledby="dns-guide-title">
      <div>
        <h2 id="dns-guide-title" className="text-base font-semibold">{g.title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{g.intro}</p>
      </div>

      <ol className="list-decimal space-y-2 pl-5 text-sm">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>

      <div>
        <h3 className="mb-2 text-sm font-semibold">{g.recordsTitle}</h3>
        {records.length === 0 ? (
          <p className="text-sm text-muted-foreground">{g.enterDomainFirst}</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-2">{g.colType}</th>
                  <th scope="col" className="px-3 py-2">{g.colHost}</th>
                  <th scope="col" className="px-3 py-2">{g.colValue}</th>
                  <th scope="col" className="px-3 py-2">{g.colTtl}</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.type} className="border-t border-border">
                    <td className="px-3 py-2 font-mono font-semibold">{record.type}</td>
                    <td className="px-3 py-2 font-mono">{record.host}</td>
                    <td className="px-3 py-2">
                      <span className="inline-flex items-center gap-2">
                        <span className="font-mono">{record.value}</span>
                        <button
                          type="button"
                          onClick={() => copy(record.value)}
                          className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-xs hover:bg-muted"
                          aria-label={`${g.copy} ${record.value}`}
                        >
                          {copied === record.value ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                          {copied === record.value ? g.copied : g.copy}
                        </button>
                      </span>
                    </td>
                    <td className="px-3 py-2">{g.ttlAuto}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ul className="space-y-1 text-xs text-muted-foreground">
        <li>{g.nameserverNote}</li>
        <li>{g.subdomainNote}</li>
      </ul>
    </section>
  );
}
