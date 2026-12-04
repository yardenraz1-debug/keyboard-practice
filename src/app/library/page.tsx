"use client";

// The free library: search classical and well-known piano pieces (Hebrew or English), open one in the player.

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { TopBar, field } from "@/components/ui";
import { api, ApiError } from "@/lib/client/api";
import type { ScoreInfo } from "@/lib/client/score/upload";
import { LIBRARY, libraryComposers, searchLibrary, type LibraryEntry } from "@/lib/library";

export default function LibraryPage() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [composer, setComposer] = useState<string | null>(null);
  const [easy, setEasy] = useState(false);
  const [mine, setMine] = useState<Set<string>>(new Set());
  const [opening, setOpening] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const composers = useMemo(() => libraryComposers(), []);
  const results = useMemo(() => searchLibrary(q, { easyOnly: easy, composer: composer ?? undefined, limit: 80 }), [q, easy, composer]);

  // Which library pieces she already has (to mark them ✓).
  useEffect(() => {
    api<{ scores: ScoreInfo[] }>("/api/scores")
      .then((r) => setMine(new Set(r.scores.map((s) => s.source_url).filter((u): u is string => !!u))))
      .catch(() => {});
  }, []);

  async function open(e: LibraryEntry) {
    setOpening(e.id);
    setError(null);
    try {
      const r = await api<{ score: { id: string } }>("/api/library/open", { body: { id: e.id } });
      router.push(`/s/${r.score.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "שגיאה");
      setOpening(null);
    }
  }

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pb-8 safe-bottom land:max-w-3xl">
      <TopBar back="/pieces" title="🔎 ספריית יצירות" />

      <input
        className={field}
        type="search"
        placeholder="חיפוש: מוצרט, לאליזה, Canon, נוקטורן..."
        value={q}
        onChange={(e) => setQ(e.target.value)}
        enterKeyHint="search"
      />

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 text-[14px]">
        <button className={`shrink-0 rounded-full px-3 py-2 ${easy ? "bg-accent text-on-accent" : "bg-accent-soft"}`} onClick={() => setEasy((v) => !v)}>
          🌱 קל למתחילים
        </button>
        {composers.map((c) => (
          <button
            key={c.he}
            className={`shrink-0 rounded-full px-3 py-2 ${composer === c.he ? "bg-accent text-on-accent" : "bg-accent-soft"}`}
            onClick={() => setComposer((v) => (v === c.he ? null : c.he))}
          >
            {c.he} <span className="opacity-60">{c.count}</span>
          </button>
        ))}
      </div>

      {error && <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>}

      <p className="text-sm text-muted">
        {results.length === 0 ? "לא נמצאו יצירות" : q || composer || easy ? `${results.length}${results.length === 80 ? "+" : ""} תוצאות` : `${LIBRARY.length} יצירות בספרייה`}
      </p>

      <ul className="space-y-2 land:grid land:grid-cols-2 land:gap-2 land:space-y-0">
        {results.map((e) => {
          const have = mine.has(e.url);
          return (
            <li key={e.id}>
              <button
                disabled={!!opening}
                onClick={() => void open(e)}
                className="flex w-full items-center gap-3 rounded-2xl bg-card px-4 py-3 text-start ring-1 ring-line active:bg-accent-soft disabled:opacity-60"
              >
                <div className="min-w-0 flex-1" dir="auto">
                  <div className="truncate font-semibold" dir="ltr" style={{ textAlign: "right" }}>
                    {e.title}
                  </div>
                  {e.movement && (
                    <div className="truncate text-sm" dir="ltr" style={{ textAlign: "right" }}>
                      {e.movement}
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-sm text-muted">
                    <span>{e.composerHe ?? e.composer}</span>
                    {e.easy && <span className="rounded-full bg-green-100 px-2 text-xs text-green-800">קל</span>}
                    {have && <span className="rounded-full bg-accent-soft px-2 text-xs text-accent">✓ ביצירות שלי</span>}
                  </div>
                </div>
                <span className="shrink-0 text-2xl text-accent">{opening === e.id ? <span className="block h-6 w-6 animate-spin rounded-full border-4 border-accent-soft border-t-accent" /> : "▶"}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <p className="pt-2 text-xs leading-relaxed text-muted">
        התווים מגיעים מאוספים חופשיים: MuseTrainer (נחלת הכלל) ו-KernScores של Craig Stuart Sapp (CC BY-NC-SA 4.0, לשימוש אישי שאינו מסחרי). יצירה שנפתחת נשמרת אצלך ב&quot;היצירות שלי&quot;.
      </p>
    </main>
  );
}
