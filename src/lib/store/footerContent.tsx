import { storeBase } from "@/lib/utils/storePath";
export const footerContent = {
  brand: {
    name: "Shei Hoise ",
    description:
      "A smart store management platform built for independent sellers. Manage products, track orders, and grow your business from one simple dashboard.",
  },
  links: {
    shop: [
      { label: "All Products", href: "#" },
      { label: "Audio", href: "#" },
      { label: "Wearables", href: "#" },
      { label: "Smartphones", href: "#" },
      { label: "Laptops", href: "#" },
    ],
    company: [
      { label: "About Us", href: "/about" },
      // { label: "Careers", href: "#" },
      // { label: "Blog", href: "#" },
      // { label: "Press", href: "#" },
      { label: "Contact", href: "/contact-us" },
    ],
    // storeCompany: [
    //   { label: "About Us", href: "/about" },
    //   // { label: "Careers", href: "#" },
    //   // { label: "Blog", href: "#" },
    //   // { label: "Press", href: "#" },
    //   { label: "Contact", href: "/contact-us" },
    // ],
    support: [
      { label: "Help Center", href: "/help-center" },
      { label: "For Facebook sellers", href: "/facebook-sellers" },
      // { label: "Shipping & Returns", href: "#" },
      // { label: "Warranty", href: "#" },
      // { label: "Privacy Policy", href: "#" },
      // { label: "Terms of Service", href: "#" },
    ],
  },
  bottomLinks: [
    { label: "Privacy & Policy", href: "/privacy-policy" },
    { label: "Terms & Condition", href: "/terms-and-conditions" },
    // { label: "Cookies", href: "#" },
    // { label: "Sitemap", href: "#" },
  ],
  bottomLinksStore: (store_slug: string) => [
    { label: "Privacy & Policy", href: `${storeBase(store_slug)}/privacy-policy` },
    { label: "Terms & Condition", href: `${storeBase(store_slug)}/terms-and-conditions` },
    // { label: "Cookies", href: "#" },
    // { label: "Sitemap", href: "#" },
  ],
};
