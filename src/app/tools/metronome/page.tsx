"use client";

// The metronome on its own. It keeps ticking on other screens until stopped (the bar at the bottom shows it).

import Link from "next/link";
import { MetronomePanel } from "@/components/MetronomePanel";
import { TopBar } from "@/components/ui";

export default function MetronomePage() {
  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pb-8 safe-bottom land:max-w-2xl">
      <TopBar back="/" title="🥁 מטרונום" />
      <section className="rounded-2xl bg-card p-4 ring-1 ring-line">
        <MetronomePanel />
      </section>
      <p className="text-center text-sm text-muted">
        המטרונום ממשיך לתקתק גם במסכים אחרים (למשל מול התווים) עד שעוצרים אותו. לתרגול עם טיימר ושמירת הטמפו לכל קטע:{" "}
        <Link href="/practice" className="text-accent underline">
          התחלת תרגול
        </Link>
      </p>
    </main>
  );
}
