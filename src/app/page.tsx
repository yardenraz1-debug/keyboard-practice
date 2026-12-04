"use client";

// Home: greeting, (soon) the practice button, and her pieces.

import Link from "next/link";
import { useEffect, useState } from "react";
import { InstallCard } from "@/components/InstallCard";
import { PieceCard } from "@/components/PieceCard";
import { UploadScoreButton } from "@/components/score/UploadScoreButton";
import { useRouter } from "next/navigation";
import { btn, Loading, TopBar } from "@/components/ui";
import { api } from "@/lib/client/api";
import { useMe } from "@/lib/client/useMe";
import { PIECE_LABEL, type PieceStatus, type PieceSummary } from "@/lib/practice";

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return "לילה טוב";
  if (h < 12) return "בוקר טוב";
  if (h < 17) return "צהריים טובים";
  if (h < 21) return "ערב טוב";
  return "לילה טוב";
}

const COMING = [
  { icon: "⏱️", title: "טיימר תרגול", text: "התחלה בלחיצה אחת, ופתק קצר לפעם הבאה", phase: 6 },
  { icon: "🥁", title: "מטרונום", text: "זוכר את הטמפו של כל קטע ומראה את ההתקדמות", phase: 6 },
];

interface SongItem {
  id: string;
  title: string;
  artist: string | null;
  chords: string[];
}

function SongsList() {
  const [songs, setSongs] = useState<SongItem[] | null>(null);
  useEffect(() => {
    api<{ songs: SongItem[] }>("/api/songs")
      .then((r) => setSongs(r.songs))
      .catch(() => setSongs([]));
  }, []);
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">השירים שלי</h2>
        <Link href="/songs/new" className={btn.soft + " py-2"}>
          ➕ שיר חדש
        </Link>
      </div>
      {songs?.length === 0 && (
        <Link href="/songs/new" className="block rounded-2xl border-2 border-dashed border-line p-5 text-center text-muted">
          <div className="text-3xl">🎤</div>
          <div className="mt-1 font-medium">שירים עם אקורדים</div>
          <div className="text-sm">מ-Tab4u, Ultimate Guitar או כל אתר אקורדים, בעברית ובאנגלית</div>
        </Link>
      )}
      {songs?.map((s) => (
        <Link key={s.id} href={`/song/${s.id}`} className="flex items-center gap-3 rounded-2xl bg-card p-4 ring-1 ring-line active:bg-accent-soft">
          <span className="text-2xl">🎤</span>
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold">{s.title}</div>
            <div className="truncate text-sm text-muted">
              {s.artist ? `${s.artist} · ` : ""}
              <span dir="ltr">{s.chords.join(" ")}</span>
            </div>
          </div>
        </Link>
      ))}
    </section>
  );
}

function PiecesList() {
  const router = useRouter();
  const [pieces, setPieces] = useState<PieceSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  useEffect(() => {
    api<{ pieces: PieceSummary[] }>("/api/pieces")
      .then((r) => setPieces(r.pieces))
      .catch((e) => setError((e as Error).message));
  }, []);

  if (error) return <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>;
  if (!pieces) return <Loading />;

  const groups: PieceStatus[] = showArchived ? ["learning", "repertoire", "archived"] : ["learning", "repertoire"];
  const archived = pieces.filter((p) => p.status === "archived").length;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">היצירות שלי</h2>
        <Link href="/pieces/new" className={btn.soft + " py-2"}>
          ➕ יצירה חדשה
        </Link>
      </div>
      <Link href="/library" className="flex items-center gap-3 rounded-2xl bg-accent-soft px-4 py-4 active:opacity-80">
        <span className="text-3xl">🔎</span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">ספריית יצירות</div>
          <div className="text-sm text-muted">מוצרט, לאליזה, קאנון, שופן ועוד: נפתח ישר עם תווים חיים</div>
        </div>
        <span className="text-xl text-accent">←</span>
      </Link>
      <div className="grid grid-cols-2 gap-2">
        <Link href="/scan" className={btn.ghost + " text-[15px]"}>
          📷 צילום תווים
        </Link>
        <UploadScoreButton className={btn.ghost + " w-full text-[15px]"} label="📂 קובץ תווים" onDone={(s) => router.push(`/s/${s.id}`)} />
      </div>
      {pieces.length === 0 && (
        <Link href="/pieces/new" className="block rounded-2xl border-2 border-dashed border-line p-6 text-center text-muted">
          <div className="text-3xl">🎼</div>
          <div className="mt-1 font-medium">עוד אין יצירות</div>
          <div className="text-sm">אפשר להוסיף יצירה ולחלק אותה לקטעים</div>
        </Link>
      )}
      {groups.map((g) => {
        const list = pieces.filter((p) => p.status === g);
        if (!list.length) return null;
        return (
          <div key={g} className="space-y-2">
            {(g !== "learning" || groups.some((x) => x !== "learning" && pieces.some((p) => p.status === x))) && (
              <h3 className="pt-1 text-sm font-semibold text-muted">{PIECE_LABEL[g]}</h3>
            )}
            {list.map((p) => (
              <PieceCard key={p.id} piece={p} />
            ))}
          </div>
        );
      })}
      {archived > 0 && (
        <button className="w-full py-2 text-sm text-muted" onClick={() => setShowArchived((v) => !v)}>
          {showArchived ? "הסתרת הארכיון" : `בארכיון (${archived})`}
        </button>
      )}
    </section>
  );
}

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
      </section>

      <button disabled className="flex w-full flex-col items-center gap-1 rounded-3xl bg-accent py-8 text-white opacity-60 shadow-sm">
        <span className="text-4xl">▶</span>
        <span className="text-xl font-semibold">התחלת תרגול</span>
        <span className="text-sm opacity-90">בקרוב (שלב 6)</span>
      </button>

      <PiecesList />

      <SongsList />

      <section className="space-y-3">
        <h2 className="text-xl font-bold">כלים</h2>
        <div className="grid grid-cols-2 gap-2">
          <Link href="/tools/chords" className="rounded-2xl bg-card p-4 ring-1 ring-line active:bg-accent-soft">
            <div className="text-3xl">🎼</div>
            <div className="mt-1 font-semibold">אקורדים</div>
            <div className="text-sm text-muted">איזה אקורד אני מנגנת, ואיך מנגנים כל אקורד עם אצבוע</div>
          </Link>
          <Link href="/tools/progression" className="rounded-2xl bg-card p-4 ring-1 ring-line active:bg-accent-soft">
            <div className="text-3xl">🔀</div>
            <div className="mt-1 font-semibold">מהלך אקורדים</div>
            <div className="text-sm text-muted">מה לנגן אחרי: להגביר מתח, לשמור עליו או להרפות</div>
          </Link>
        </div>
      </section>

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
