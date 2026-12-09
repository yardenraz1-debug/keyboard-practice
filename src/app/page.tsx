"use client";

// Tab "כלים" (the home screen): greeting, practice (today, streak, an idea), improvisation and singing,
// and the tools. Her songs and pieces have their own tabs.

import Link from "next/link";
import { Zoom } from "@/components/Zoom";
import { InstallCard } from "@/components/InstallCard";
import { TodayCard } from "@/components/practice/TodayCard";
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


export default function Home() {
  const { me, error } = useMe();
  if (error) return <p className="m-5 rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>;
  if (!me?.user) return <Loading />;
  const firstName = me.user.full_name.split(" ")[0];

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-5 px-4 pb-6 land:max-w-2xl">
      <TopBar title="יומן נגינה">
        <Link href="/settings" aria-label="הגדרות" className="flex h-11 w-11 items-center justify-center rounded-full text-2xl active:bg-accent-soft">
          ⚙️
        </Link>
      </TopBar>

      <section className="space-y-1">
        <h1 className="text-2xl font-bold">
          {greeting()}, {firstName} 🎹
        </h1>
      </section>

      <TodayCard />

      <Zoom href="/jam">
      <Link href="/jam" transitionTypes={["nav-zoom"]} className="flex items-center gap-3 rounded-2xl bg-card p-4 ring-1 ring-line active:bg-accent-soft">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-3xl">🎤</div>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">אלתור ושירה</div>
          <div className="text-sm text-muted">להקת ג&apos;אז מנגנת סטנדרטים ובלוז, ואת שרה ומאלתרת מעליה, בסולם ובטמפו שלך</div>
        </div>
        <span className="text-2xl text-muted">‹</span>
      </Link>
      </Zoom>

      <section className="space-y-3">
        <h2 className="text-xl font-bold">כלי לימוד ותרגול</h2>
        <div className="grid grid-cols-2 gap-2">
          <Zoom href="/tools/chords">
          <Link href="/tools/chords" transitionTypes={["nav-zoom"]} className="rounded-2xl bg-card p-4 ring-1 ring-line active:bg-accent-soft">
            <div className="text-3xl">🎼</div>
            <div className="mt-1 font-semibold">אקורדים</div>
            <div className="text-sm text-muted">איזה אקורד אני מנגנת, ואיך מנגנים כל אקורד עם אצבוע</div>
          </Link>
          </Zoom>
          <Zoom href="/tools/progression">
          <Link href="/tools/progression" transitionTypes={["nav-zoom"]} className="rounded-2xl bg-card p-4 ring-1 ring-line active:bg-accent-soft">
            <div className="text-3xl">🔀</div>
            <div className="mt-1 font-semibold">מהלך אקורדים</div>
            <div className="text-sm text-muted">מה לנגן אחרי, ב-7 סגנונות, ומהלכים מפורסמים</div>
          </Link>
          </Zoom>
          <Zoom href="/tools/circle">
          <Link href="/tools/circle" transitionTypes={["nav-zoom"]} className="rounded-2xl bg-card p-4 ring-1 ring-line active:bg-accent-soft">
            <div className="text-3xl">🎡</div>
            <div className="mt-1 font-semibold">מעגל הקווינטות</div>
            <div className="text-sm text-muted">סימני מפתח, סולמות קרובים והאקורדים של כל סולם</div>
          </Link>
          </Zoom>
          <Zoom href="/tools/metronome">
          <Link href="/tools/metronome" transitionTypes={["nav-zoom"]} className="rounded-2xl bg-card p-4 ring-1 ring-line active:bg-accent-soft">
            <div className="text-3xl">🥁</div>
            <div className="mt-1 font-semibold">מטרונום</div>
            <div className="text-sm text-muted">טאפ, חלוקות והגברה הדרגתית עד הטמפו</div>
          </Link>
          </Zoom>
          <Zoom href="/tools/modes">
          <Link href="/tools/modes" transitionTypes={["nav-zoom"]} className="col-span-2 flex items-center gap-3 rounded-2xl bg-card p-4 ring-1 ring-line active:bg-accent-soft">
            <div className="text-3xl">🎶</div>
            <div className="min-w-0">
              <div className="font-semibold">מודוסים וסולמות</div>
              <div className="text-sm text-muted">דורי, מיקסולידי, לידי ועוד: הצלילים, הצבע של כל אחד ולאיזה אקורד הוא מתאים</div>
            </div>
          </Link>
          </Zoom>
        </div>
      </section>

      <InstallCard compact />

    </main>
  );
}
