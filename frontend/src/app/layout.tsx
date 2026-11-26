import type { Metadata } from "next";
import "./globals.css";
import { site } from "@/site.config";

export const metadata: Metadata = {
  title: site.title,
  description:
    "Independent computational proof of concept: grid, random, space-filling and Gaussian-process Bayesian optimisation on a noisy synthetic resonance signal. Not a physical sensor simulation.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <body className="antialiased">{children}</body>
    </html>
  );
}
