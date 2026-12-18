import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "./components/ui/sheiSonner/sonner"; // Import your custom Toaster
import { CartProvider } from "@/lib/context/CartContext";
import MotionProvider from "./components/motion/MotionProvider";
import { AntdRegistry } from "@ant-design/nextjs-registry";
import { PlatformGoogleTag } from "./components/common/PlatformGoogleTag";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Without a base URL, share images (the default opengraph/twitter images) on
// every page that doesn't set its own would point at localhost.
const baseUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title: "Shei Hoise",
  description: "Shei Hoise is an e-commerce powered by MIANS",
  verification: {
    google: "696SaU0FXmEwqbLTAV6wbTuBrFDJc0dfnJrjF3Hi9Kg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
<html lang='en' suppressHydrationWarning>
  <head>
    {/* Shei Hoise's own tag: platform pages only. Shop pages load the shop's own tag. */}
    <PlatformGoogleTag />
  </head>
  <body
    suppressHydrationWarning
    className={`${geistSans.variable} ${geistMono.variable} antialiased`}
  >
          <AntdRegistry>
          <MotionProvider>
            <CartProvider>
              {children}
              <Toaster position='top-right' />
            </CartProvider>
          </MotionProvider>
        </AntdRegistry>
      </body>
    </html>
  );
}
