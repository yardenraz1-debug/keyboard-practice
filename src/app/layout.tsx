import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Frank_Ruhl_Libre, Fredoka, Heebo, Rubik } from "next/font/google";
import "./globals.css";
import { AudioUnlock } from "@/components/AudioUnlock";
import { NoBrowserMenu } from "@/components/NoBrowserMenu";
import { OfflineSupport } from "@/components/OfflineSupport";
import { PracticeBar } from "@/components/PracticeBar";
import { TabBar } from "@/components/TabBar";
import { ThemeWatcher } from "@/components/ThemeWatcher";
import { WhatsNew } from "@/components/WhatsNew";
import { BACK_SCRIPT, LOOK_SCRIPT, THEME_SCRIPT } from "@/lib/headScripts";

// Hebrew fonts, self-hosted by Next.js at build time (work offline later). Each theme picks its own;
// only the default theme's font is preloaded, the others load when their theme is chosen.
const fredoka = Fredoka({ variable: "--font-fredoka", subsets: ["hebrew", "latin"] });
const heebo = Heebo({ variable: "--font-heebo", subsets: ["hebrew", "latin"], preload: false });
const frank = Frank_Ruhl_Libre({ variable: "--font-frank", subsets: ["hebrew", "latin"], weight: ["500", "700"], preload: false });
const rubik = Rubik({ variable: "--font-rubik", subsets: ["hebrew", "latin"], preload: false });

export const metadata: Metadata = {
  title: "יומן נגינה",
  description: "יומן נגינה - תרגול קלידים",
  // iPhone: open full screen from the home screen, with its own name.
  appleWebApp: { capable: true, title: "יומן נגינה", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#fff6f4",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="he" dir="rtl" data-theme="pastel" suppressHydrationWarning className={`${fredoka.variable} ${heebo.variable} ${frank.variable} ${rubik.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT + LOOK_SCRIPT + BACK_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <ThemeWatcher />
        <AudioUnlock />
        <OfflineSupport />
        <NoBrowserMenu />
        <PracticeBar />
        {/* Screens wait for their data while she moves to them (useApi.ts); this boundary is only a safety net
            (it never shows during a move, as it is already on screen). */}
        <Suspense fallback={null}>{children}</Suspense>
        <TabBar />
        <WhatsNew />
      </body>
    </html>
  );
}
