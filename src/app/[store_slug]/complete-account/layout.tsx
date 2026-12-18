import type { Metadata } from "next";
import type { ReactNode } from "react";

// Private, per-visitor page: keep it out of search results. Its own title so
// it no longer shares the store home page's.
export const metadata: Metadata = {
  title: "Complete your account",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
