import type { Metadata, Viewport } from "next";
import { Rubik } from "next/font/google";
import "./globals.css";
import { NoBrowserMenu } from "@/components/NoBrowserMenu";
import { OfflineSupport } from "@/components/OfflineSupport";
import { PracticeBar } from "@/components/PracticeBar";

// Hebrew font, self-hosted by Next.js at build time (works offline later).
const rubik = Rubik({
  variable: "--font-rubik",
  subsets: ["hebrew", "latin"],
});

export const metadata: Metadata = {
  title: "יומן נגינה",
  description: "יומן נגינה - תרגול קלידים",
  // iPhone: open full screen from the home screen, with its own name.
  appleWebApp: { capable: true, title: "יומן נגינה", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#5b3fa0",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="he" dir="rtl" className={`${rubik.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <OfflineSupport />
        <NoBrowserMenu />
        <PracticeBar />
        {children}
      </body>
    </html>
  );
}
