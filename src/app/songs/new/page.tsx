"use client";

// New song: search the chord sites, then bring the song in by its link (or by pasting the text).
// On Android the installed app is also in the Share menu: share a song page from Chrome to it.

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { btn, field, Tabs, TopBar } from "@/components/ui";
import { api, ApiError, type Me } from "@/lib/client/api";
import { shrinkPhoto } from "@/lib/client/images";

type Mode = "link" | "text" | "photo";

const SITES = [
  { label: "Tab4u", q: (s: string) => `${s} אקורדים site:tab4u.com` },
  { label: "Ultimate Guitar", q: (s: string) => `${s} chords site:ultimate-guitar.com` },
  { label: "כל האתרים", q: (s: string) => `${s} אקורדים` },
];

const firstUrl = (s: string) => s.match(/https?:\/\/[^\s]+/)?.[0] ?? null;

function NewSong() {
  const router = useRouter();
  const params = useSearchParams();
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<Mode>("link");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ai, setAi] = useState<boolean | null>(null);
  const started = useRef(false);
  const photoInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    api<Me>("/api/me")
      .then((m) => setAi(!!m.ai))
      .catch(() => setAi(false));
  }, []);

  async function save(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ song: { id: string } }>("/api/songs", { body });
      router.replace(`/song/${r.song.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "שגיאה");
      setBusy(false);
    }
  }

  // Shared from another app (Android share menu): a link imports right away; other text is pasted in.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const shared = [params.get("url"), params.get("text"), params.get("title")].filter(Boolean).join(" ");
    if (!shared) return;
    const link = firstUrl(shared);
    if (link) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- arriving from the share menu
      setUrl(link);
      void save({ url: link });
    } else {
      setMode("text");
      setText(params.get("text") ?? "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  async function pasteFromClipboard() {
    try {
      const t = await navigator.clipboard.readText();
      const link = firstUrl(t);
      if (link) {
        setMode("link");
        setUrl(link);
      } else if (t.trim()) {
        setMode("text");
        setText(t);
      }
    } catch {
      setError("לא הצלחתי לקרוא מהלוח. אפשר להדביק בלחיצה ארוכה על השדה.");
    }
  }

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-5 px-4 pb-8 safe-bottom">
      <TopBar back="/songs" title="🎤 שיר חדש" />

      <section className="space-y-2">
        <h2 className="font-semibold">1. חיפוש השיר</h2>
        <input className={field} type="search" placeholder="שם השיר והזמר/ת" value={query} onChange={(e) => setQuery(e.target.value)} enterKeyHint="search" />
        <div className="flex flex-wrap gap-2">
          {SITES.map((s) => (
            <a
              key={s.label}
              href={`https://www.google.com/search?q=${encodeURIComponent(s.q(query.trim()))}`}
              target="_blank"
              rel="noreferrer"
              aria-disabled={!query.trim()}
              className={`rounded-full px-3 py-2 text-[15px] ${query.trim() ? "bg-accent-soft" : "pointer-events-none bg-gray-100 text-muted"}`}
            >
              🔎 {s.label}
            </a>
          ))}
        </div>
        <p className="text-sm text-muted">בדף של השיר: ב-Android אפשר ללחוץ &quot;שיתוף&quot; ולבחור &quot;יומן נגינה&quot;. או להעתיק את הקישור ולחזור לכאן.</p>
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">2. הבאת השיר לאפליקציה</h2>
        <button className={btn.soft + " w-full"} onClick={() => void pasteFromClipboard()}>
          📋 הדבקה מהלוח
        </button>
        <Tabs<Mode>
          value={mode}
          onChange={setMode}
          items={[
            ["link", "קישור"],
            ["text", "טקסט"],
            ["photo", "📷 צילום"],
          ]}
        />
        {mode === "photo" ? (
          <div className="space-y-3">
            <p className="text-[15px] text-muted">צילום של דף שיר עם אקורדים (שירון, דף מודפס, מסך). אפשר כמה עמודים של אותו שיר, לפי הסדר.</p>
            {ai === false && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">קריאת צילומים צריכה מפתח AI חינמי ב-Vercel (GEMINI_API_KEY, אותו מפתח כמו בספר המתכונים).</p>}
            <input
              ref={photoInput}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                setPhotos((p) => [...p, ...files].slice(0, 4));
              }}
            />
            {photos.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {photos.map((f, i) => (
                  <button key={i} className="relative rounded-xl bg-accent-soft px-3 py-2 text-sm" onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))}>
                    📄 עמוד {i + 1} ✕
                  </button>
                ))}
              </div>
            )}
            <button className={btn.soft + " w-full"} disabled={photos.length >= 4} onClick={() => photoInput.current?.click()}>
              {photos.length ? "➕ עוד עמוד" : "📷 צילום או בחירת תמונה"}
            </button>
            <button
              className={btn.primary + " w-full"}
              disabled={busy || !photos.length || ai === false}
              onClick={async () => {
                setBusy(true);
                setError(null);
                try {
                  const images = await Promise.all(photos.map(shrinkPhoto));
                  await save({ images, title, artist });
                } catch {
                  setError("לא הצלחתי לקרוא את התמונה");
                  setBusy(false);
                }
              }}
            >
              {busy ? "קורא את השיר מהתמונה (עד דקה)..." : "קריאת השיר מהתמונה"}
            </button>
          </div>
        ) : mode === "link" ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (url.trim()) void save({ url: url.trim() });
            }}
          >
            <input className={field} dir="ltr" inputMode="url" placeholder="https://www.tab4u.com/..." value={url} onChange={(e) => setUrl(e.target.value)} />
            <button className={btn.primary + " w-full"} disabled={busy || !firstUrl(url)}>
              {busy ? "מביא את השיר..." : "ייבוא השיר"}
            </button>
          </form>
        ) : (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void save({ text, title, artist });
            }}
          >
            <div className="flex gap-2">
              <input className={field} placeholder="שם השיר" value={title} onChange={(e) => setTitle(e.target.value)} />
              <input className={field} placeholder="מבצע/ת" value={artist} onChange={(e) => setArtist(e.target.value)} />
            </div>
            <textarea
              className={field + " min-h-56 font-mono text-[15px]"}
              dir="auto"
              placeholder={"Am        G\nשורה ראשונה של השיר\nF         E\nשורה שנייה"}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <button className={btn.primary + " w-full"} disabled={busy || !text.trim()}>
              {busy ? "שומר..." : "שמירת השיר"}
            </button>
          </form>
        )}
        {error && <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>}
        <p className="text-xs text-muted">השיר נשמר אצלך בלבד, לשימוש אישי.</p>
      </section>
    </main>
  );
}

export default function NewSongPage() {
  return (
    <Suspense>
      <NewSong />
    </Suspense>
  );
}
