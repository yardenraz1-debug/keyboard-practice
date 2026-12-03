"use client";

// Home. Phase 1: the app opens, she is signed in, and it can be added to the home screen.
// The practice button, pieces and metronome arrive in the next phases.

import Link from "next/link";
import { InstallCard } from "@/components/InstallCard";
import { Loading, TopBar } from "@/components/ui";
import { useMe } from "@/lib/client/useMe";

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return "לילה טוב";
  if (h < 12) return "בוקר טוב";
  if (h < 17) return "צהריים טובים";
  if (h < 21) return "ערב טוב";
  return "לילה טוב";
}

const COMING = [
  { icon: "🎼", title: "יצירות וקטעים", text: "לחלק כל יצירה לקטעים, עם מצב וטמפו יעד לכל קטע", phase: 2 },
  { icon: "⏱️", title: "טיימר תרגול", text: "התחלה בלחיצה אחת, ופתק קצר לפעם הבאה", phase: 3 },
  { icon: "🥁", title: "מטרונום", text: "זוכר את הטמפו של כל קטע ומראה את ההתקדמות", phase: 4 },
  { icon: "🎸", title: "ייבוא אקורדים ותווים", text: "מקישור לאתר אקורדים, בעברית ובאנגלית", phase: 5 },
];

export default function Home() {
  const { me, error } = useMe();
  if (error) return <p className="m-5 rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>;
  if (!me?.user) return <Loading />;
  const firstName = me.user.full_name.split(" ")[0];

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-5 px-4 pb-8 safe-bottom">
      <TopBar title="יומן נגינה">
        <Link href="/settings" aria-label="הגדרות" className="flex h-11 w-11 items-center justify-center rounded-full text-2xl active:bg-accent-soft">
          ⚙️
        </Link>
      </TopBar>

      <section className="space-y-1">
        <h1 className="text-2xl font-bold">
          {greeting()}, {firstName} 🎹
        </h1>
        <p className="text-muted">זו גרסת הניסיון הראשונה. הכניסה והשמירה כבר עובדות.</p>
      </section>

      <button disabled className="flex w-full flex-col items-center gap-1 rounded-3xl bg-accent py-8 text-white opacity-60 shadow-sm">
        <span className="text-4xl">▶</span>
        <span className="text-xl font-semibold">התחלת תרגול</span>
        <span className="text-sm opacity-90">בקרוב (שלב 3)</span>
      </button>

      <InstallCard compact />

      <section className="space-y-2">
        <h2 className="font-semibold text-muted">מה מגיע בשלבים הבאים</h2>
        <ul className="space-y-2">
          {COMING.map((c) => (
            <li key={c.title} className="flex items-start gap-3 rounded-2xl bg-card p-4 ring-1 ring-line">
              <span className="text-2xl">{c.icon}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{c.title}</span>
                  <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs text-accent">שלב {c.phase}</span>
                </div>
                <p className="text-[15px] text-muted">{c.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
