import type { Metadata } from "next";
import Script from "next/script";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "./components/ui/sheiSonner/sonner"; // Import your custom Toaster
import { CartProvider } from "@/lib/context/CartContext";
import MotionProvider from "./components/motion/MotionProvider";
import { AntdRegistry } from "@ant-design/nextjs-registry";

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
    {/* lazyOnload: loads once the browser is idle after the load event.
        afterInteractive ran gtag (~100ms + a ~75ms timer task at 4x CPU
        throttle) during hydration, right when shoppers first tap. The inline
        dataLayer queue below records everything until the library arrives. */}
    <Script
      src='https://www.googletagmanager.com/gtag/js?id=GT-TXB8WH4D'
      strategy='lazyOnload'
    />
    <Script id='google-analytics' strategy='lazyOnload'>
      {`
        window.dataLayer = window.dataLayer || [];
        function gtag() {
          window.dataLayer.push(arguments);
        }
        gtag('js', new Date());
        gtag('config', 'GT-TXB8WH4D');
      `}
    </Script>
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
