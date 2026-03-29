import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "ClaimPilot",
  description: "Discover government benefits you qualify for",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        {/* 880px max-width — narrower than typical, forces focus */}
        <div className="mx-auto max-w-[880px] px-5 sm:px-10 lg:px-20">
          {children}
        </div>
      </body>
    </html>
  );
}
