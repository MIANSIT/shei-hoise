"use client";
import { storeHome } from "@/lib/utils/storePath";

import Link from "next/link";
import Image from "next/image";
import { useTranslation } from "@/lib/hook/useTranslation";

type FooterBottomProps = {
  links: { label: string; href: string }[];
  brandName: string | React.ReactNode;
  storeLogo?: string | null;
  storeName?: string;
  storeSlug?: string; // Make optional
  isStore?: boolean; // Add flag to identify if it's a store
  storeDescription?: string; // NEW
};
function linkify(text: string) {
  // Regex to match URLs
  const urlRegex = /(https?:\/\/[^\s]+)/g;

  // Split the text by URLs
  const parts = text.split(urlRegex);

  return parts.map((part, index) => {
    if (urlRegex.test(part)) {
      return (
        <a
          key={index}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline hover:opacity-80"
        >
          {part}
        </a>
      );
    }
    return part;
  });
}
export default function FooterBottom({
  links,
  brandName,
  storeLogo,
  storeName,
  storeSlug,
  storeDescription,
  isStore = false, // Default to false for main website
}: FooterBottomProps) {
  const t = useTranslation();

  const translateLink = (label: string) => {
    if (label === "Privacy & Policy") return t.landing.footerPrivacy;
    if (label === "Terms & Condition") return t.landing.footerTerms;
    return label;
  };
  return (
    <div className="border-t border-border ">
      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Desktop Layout */}
        <div className="hidden md:block">
          {isStore ? (
            // Store Layout
            <div className="flex flex-row justify-between items-center">
              {/* Left: Logo and Store Name */}
              <div className="flex items-center gap-3">
                {isStore && (
                  <div className="flex justify-between items-start mb-6">
                    {/* Left: Logo + Name on same line, Description below */}
                    <div className="flex flex-col">
                      <div className="flex items-center gap-3">
                        {storeLogo && (
                          <Image
                            src={storeLogo}
                            alt={
                              storeName ||
                              (typeof brandName === "string"
                                ? brandName
                                : "Shei Hoise")
                            }
                            width={40}
                            height={40}
                            className="w-10 h-10 object-contain"
                          />
                        )}

                        {storeName && (
                          <Link
                            href={`${storeHome(storeSlug)}`}
                            className="text-base font-semibold text-foreground hover:opacity-80 transition-opacity"
                          >
                            {storeName}
                          </Link>
                        )}
                      </div>

                      {storeDescription && (
                        <p className="text-sm text-muted-foreground mt-1 max-w-100">
                          {linkify(storeDescription)}
                        </p>
                      )}
                    </div>

                    {/* Right: Links */}
                  </div>
                )}
              </div>

              {/* Right: Privacy & Terms Links */}
              <div className="flex gap-8">
                {links.map((link) => (
                  <Link
                    key={link.label}
                    href={link.href}
                    className="text-sm text-foreground font-medium hover:text-primary hover:underline underline-offset-4 transition-all duration-200"
                  >
                    {translateLink(link.label)}
                  </Link>
                ))}
              </div>
            </div>
          ) : (
            // Main Website Layout
            <div className="flex flex-row justify-between items-center">
              {/* Left: Copyright */}
              <p className="text-sm text-muted-foreground">
                © 2025{" "}
                <Link
                  href="/"
                  className="text-foreground font-medium hover:text-primary hover:underline underline-offset-4 transition-all duration-200"
                >
                  {brandName}
                  <span
                    className="text-[10px] font-semibold text-white 
               bg-linear-to-r from-teal-400 to-blue-500 
               rounded-md px-1 -translate-y-1 shadow-md 
               uppercase tracking-wider"
                  >
                    Beta
                  </span>
                </Link>{" "}
                . {t.landing.allRightsReserved}
              </p>

              {/* Right: Links */}
              <div className="flex gap-8">
                {links.map((link) => (
                  <Link
                    key={link.label}
                    href={link.href}
                    className="text-sm text-foreground font-medium hover:text-primary hover:underline underline-offset-4 transition-all duration-200"
                  >
                    {translateLink(link.label)}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Store Copyright (only for stores) */}
          {isStore && (
            <div className="text-center border-t border-border pt-4">
              <p className="text-sm text-muted-foreground">
                © 2025{" "}
                <Link
                  href="/"
                  className="text-foreground font-medium hover:text-primary hover:underline underline-offset-4 transition-all duration-200"
                >
                  {brandName}
                  <span
                    className="text-[10px] font-semibold text-white 
               bg-linear-to-r from-teal-400 to-blue-500 
               rounded-md px-1 -translate-y-1 shadow-md 
               uppercase tracking-wider"
                  >
                    Beta
                  </span>
                </Link>
               {" "} . {t.landing.allRightsReserved}
              </p>
            </div>
          )}
        </div>

        {/* Mobile Layout */}
        <div className="md:hidden flex flex-col items-center space-y-6">
          {isStore && (storeLogo || storeName) && (
            // Store Logo and Name (Mobile)
            <div className="text-center">
              {storeLogo && (
                <Link
                  href={`${storeHome(storeSlug)}`}
                  className="flex items-center justify-center gap-3 mb-2"
                >
                  <Image
                    src={storeLogo}
                    alt={
                      storeName ||
                      (typeof brandName === "string" ? brandName : "Shei Hoise")
                    }
                    width={40}
                    height={40}
                    className="w-10 h-10 object-contain"
                  />

                  {storeName && (
                    <span className="text-base font-semibold text-foreground">
                      {storeName}
                    </span>
                  )}
                </Link>
              )}
              {!storeLogo && storeName && (
                <Link
                  href={`${storeHome(storeSlug)}`}
                  className="text-base font-semibold text-foreground hover:opacity-80 transition-opacity"
                >
                  {storeName}
                </Link>
              )}
              {storeDescription && (
                <p className="text-sm text-muted-foreground mt-1 md:mt-0">
                  {linkify(storeDescription)}
                </p>
              )}
            </div>
          )}

          {/* Links (Both store and main website) */}
          <div className="flex flex-col items-center space-y-3 w-full max-w-xs">
            {links.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                className="text-sm text-foreground font-medium hover:text-primary hover:underline underline-offset-4 duration-200 py-2 px-4 rounded-lg bg-accent/50 hover:bg-accent transition-colors w-full text-center border border-border"
              >
                {translateLink(link.label)}
              </Link>
            ))}
          </div>

          {/* Copyright (Both store and main website) */}
          <div className="text-center border-t border-border pt-4 w-full">
            <p className="text-sm text-muted-foreground">
              © 2025{" "}
              <Link
                href="/"
                className="text-foreground font-medium hover:text-primary hover:underline underline-offset-4 transition-all duration-200"
              >
                {brandName}
              </Link>
              . {t.landing.allRightsReserved}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
