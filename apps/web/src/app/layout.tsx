import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Karigar Kart — Handmade Maker Marketplace",
  description: "Discover verified artisans, commission custom handmade products, and shop with confidence through AI-verified maker process reels and secure escrow protection.",
  keywords: ["handmade", "artisan", "marketplace", "custom orders", "verified makers", "escrow", "Indian crafts"],
  openGraph: {
    title: "Karigar Kart — Handmade Maker Marketplace",
    description: "Discover verified artisans, commission custom handmade products, and shop with confidence.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body className="antialiased min-h-screen">
        {children}
      </body>
    </html>
  );
}
