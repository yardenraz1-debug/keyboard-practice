"use client";

// Photograph sheet music: she takes (or picks) a photo of each page, can turn and reorder them, and the app
// reads them into notes that open in the live notes player (scrolling, sound, cursor, loops).
// Two readers: AI (Gemini, free, page by page from the phone) and the homr scanner (a GitHub Actions job)
// when it is connected. If the homr job doesn't start, the same pages can be read with AI instead.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { btn, field, TopBar } from "@/components/ui";
import { api, ApiError, type Me } from "@/lib/client/api";
import { photoForScan } from "@/lib/client/images";

type Engine = "ai" | "homr";
type Stage =
  | { kind: "idle" }
  | { kind: "uploading"; page: number; pages: number }
  | { kind: "queued"; since: number }
  | { kind: "reading"; page: number; pages: number; engine: Engine };

interface ScanStatus {
  id: string;
  status: "uploading" | "queued" | "running" | "done" | "error";
  page: number;
  pages: number;
  error: string | null;
  scoreId: string | null;
}

interface Photo {
  file: File;
  url: string;
  rotate: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const FRIENDLY = "לא הצלחתי לקרוא את התווים. כדאי לצלם ישר מעל הדף, באור טוב, שהדף ימלא את התמונה.";

export default function ScanPage() {
  const router = useRouter();
  const [engines, setEngines] = useState<{ homr: boolean; ai: boolean; homrBlocked?: boolean } | undefined>(undefined);
  const [online, setOnline] = useState<boolean | null>(null);
  const [engine, setEngine] = useState<Engine>("ai");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [title, setTitle] = useState("");
  const [stage, setStage] = useState<Stage>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [scanId, setScanId] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);
  const [canRetry, setCanRetry] = useState(false);
  const [waitNote, setWaitNote] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const cancelled = useRef(false);
  const switchToAi = useRef(false);
  const urls = useRef<string[]>([]);

  useEffect(() => {
    api<Me>("/api/me")
      .then((m) => {
        const e = m.scanEngines ?? { homr: !!m.scanner, ai: !!m.ai };
        setEngines(e);
        setEngine(e.ai || e.homrBlocked ? "ai" : "homr");
        setOnline(m.scannerOnline ?? null);
      })
      .catch(() => setEngines({ homr: false, ai: false }));
    const list = urls.current;
    return () => {
      cancelled.current = true;
      list.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  // Keep the screen on while reading (the reading goes on from this screen).
  const busy = stage.kind !== "idle";
  useEffect(() => {
    if (!busy || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    navigator.wakeLock.request("screen").then((l) => (lock = l)).catch(() => {});
    return () => void lock?.release().catch(() => {});
  }, [busy]);

  const addFiles = (files: File[]) => {
    const add = files.map((file) => {
      const url = URL.createObjectURL(file);
      urls.current.push(url);
      return { file, url, rotate: 0 };
    });
    setPhotos((p) => [...p, ...add].slice(0, 8));
  };
  const move = (i: number, d: number) =>
    setPhotos((p) => {
      const j = i + d;
      if (j < 0 || j >= p.length) return p;
      const next = [...p];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  /** Read the pages with AI, one request per page, until the score is ready. */
  async function readWithAi(id: string, pages: number) {
    let tries = 0;
    for (;;) {
      if (cancelled.current) return;
      let s: ScanStatus;
      try {
        s = (await api<{ scan: ScanStatus }>(`/api/scans/${id}/read`, { body: {} })).scan;
        tries = 0;
        setWaitNote(null);
      } catch (e) {
        if (e instanceof ApiError && e.reason === "offline") {
          await sleep(3000);
          continue;
        }
        // Busy, out of quota for the moment, or a page that took too long: wait and try again, a few times.
        const passing = e instanceof ApiError && (e.reason === "retry" || e.status === 502 || e.status === 504 || e.status === 503);
        if (passing && tries < 3) {
          tries++;
          const wait = 15 * tries;
          for (let left = wait; left > 0; left--) {
            if (cancelled.current) return;
            setWaitNote(`${e.reason === "retry" ? e.message : "העמוד לקח יותר מדי זמן"}. מנסה שוב בעוד ${left} שניות (${tries}/3)`);
            await sleep(1000);
          }
          setWaitNote(null);
          continue;
        }
        setWaitNote(null);
        setCanRetry(true);
        throw e;
      }
      if (s.status === "error") throw new ApiError(s.error || FRIENDLY, 500);
      if (s.status === "done" && s.scoreId) {
        router.replace(`/s/${s.scoreId}`);
        return;
      }
      if (s.status === "queued") {
        // The homr scanner took it after all: follow it.
        await followHomr(id);
        return;
      }
      setStage({ kind: "reading", page: Math.min(s.pages, s.page + 1), pages, engine: "ai" });
    }
  }

  /** Follow the homr scanner's progress; offer AI if it doesn't start. */
  async function followHomr(id: string) {
    const since = Date.now();
    setStage({ kind: "queued", since });
    for (;;) {
      await sleep(4000);
      if (cancelled.current) return;
      if (switchToAi.current) {
        switchToAi.current = false;
        setSlow(false);
        setStage({ kind: "reading", page: 1, pages: photos.length, engine: "ai" });
        await readWithAi(id, photos.length);
        return;
      }
      let s: ScanStatus;
      try {
        s = (await api<{ scan: ScanStatus }>(`/api/scans/${id}`)).scan;
      } catch (e) {
        if (e instanceof ApiError && e.reason === "offline") continue;
        throw e;
      }
      if (s.status === "queued") {
        setStage({ kind: "queued", since });
        if (Date.now() - since > 75_000) setSlow(true);
      }
      if (s.status === "running") {
        setSlow(false);
        setStage({ kind: "reading", page: Math.max(1, s.page), pages: s.pages, engine: "homr" });
      }
      if (s.status === "error") {
        if (/GitHub/.test(s.error ?? "")) {
          setEngines((e) => (e ? { ...e, homrBlocked: true } : e));
          setCanRetry(true);
        }
        throw new ApiError(s.error && !/homr|Traceback/i.test(s.error) ? s.error : FRIENDLY, 500);
      }
      if (s.status === "done" && s.scoreId) {
        router.replace(`/s/${s.scoreId}`);
        return;
      }
    }
  }

  async function scan() {
    setError(null);
    setCanRetry(false);
    setSlow(false);
    cancelled.current = false;
    try {
      // 1. The pages, one by one (each well under Vercel's upload limit).
      const { scan } = await api<{ scan: ScanStatus }>("/api/scans", { body: { pages: photos.length, title } });
      setScanId(scan.id);
      for (let i = 0; i < photos.length; i++) {
        setStage({ kind: "uploading", page: i + 1, pages: photos.length });
        const blob = await photoForScan(photos[i].file, photos[i].rotate);
        const res = await fetch(`/api/scans/${scan.id}/pages/${i + 1}`, { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: blob });
        if (!res.ok) throw new ApiError(((await res.json().catch(() => ({}))) as { error?: string }).error || "העלאת העמוד נכשלה", res.status);
        if (cancelled.current) return;
      }
      // 2. Read them.
      if (engine === "ai") {
        setStage({ kind: "reading", page: 1, pages: photos.length, engine: "ai" });
        await readWithAi(scan.id, photos.length);
      } else {
        await api(`/api/scans/${scan.id}/start`, { body: {} });
        await followHomr(scan.id);
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "שגיאה בסריקה");
      setStage({ kind: "idle" });
    }
  }

  /** After a passing problem (no quota for now, a timeout): go on with the same scan. */
  async function retry() {
    if (!scanId) return;
    setError(null);
    setCanRetry(false);
    cancelled.current = false;
    try {
      setStage({ kind: "reading", page: 1, pages: photos.length, engine: "ai" });
      await readWithAi(scanId, photos.length);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "שגיאה בסריקה");
      setStage({ kind: "idle" });
    }
  }

  const ready = engines && (engines.ai || engines.homr);
  const both = engines?.ai && engines?.homr;

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-5 px-4 pb-8 safe-bottom">
      <TopBar back="/pieces" title="📷 צילום תווים" />

      {engines && !ready && (
        <div className="space-y-2 rounded-2xl bg-amber-50 p-4 text-[15px] text-amber-900">
          <p className="font-semibold">קריאת תווים עוד לא מוגדרת</p>
          <p>צריך להגדיר את GEMINI_API_KEY ב-Vercel (קריאה עם AI, חינם), או לחבר את הסורק (scanner/SETUP.md).</p>
          <p>בינתיים: אפליקציית PlayScore 2 יודעת לצלם תווים ולייצא MusicXML, ואת הקובץ אפשר לפתוח כאן ב&quot;📂 קובץ תווים&quot;.</p>
        </div>
      )}

      <section className="space-y-2 text-[15px] text-muted">
        <p>מצלמים דף תווים מודפס, והאפליקציה הופכת אותו לתווים חיים: גוללים, שומעים, עם סמן וחזרה על תיבות.</p>
        <ul className="list-disc space-y-1 ps-5">
          <li>לצלם ישר מעל הדף, באור טוב, בלי צל</li>
          <li>שהדף ימלא את התמונה ויהיה חד</li>
          <li>יצירה של כמה עמודים: כל עמוד בצילום נפרד, לפי הסדר</li>
          <li>חלק מהתווים עלולים לצאת לא נכון, אז כדאי להקשיב ולבדוק</li>
        </ul>
      </section>

      {both && (
        <div className="space-y-2">
          <div className="text-sm text-muted">מי יקרא את התווים</div>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["ai", "🤖 AI", "חינם, מתחיל מיד, עמוד אחרי עמוד"],
                ["homr", "🎼 סורק תווים", engines?.homrBlocked ? "GitHub חוסם אותו כרגע (בעיית חיוב בחשבון GitHub)" : "homr, דרך GitHub, 2-3 דקות"],
              ] as const
            ).map(([id, label, sub]) => (
              <button key={id} disabled={busy} onClick={() => setEngine(id)} className={`rounded-2xl p-3 text-start ring-1 transition ${engine === id ? "bg-accent-soft ring-accent" : "bg-card ring-line"}`}>
                <div className="font-semibold">{label}</div>
                <div className="text-xs text-muted">{sub}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {engine === "homr" && online === false && (
        <p className="rounded-2xl bg-amber-50 p-4 text-[15px] text-amber-900">המחשב עם הסורק כבוי או לא מחובר כרגע. אפשר לסרוק בכל זאת: הסריקה תחכה ותסתיים כשהמחשב יידלק.</p>
      )}

      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          addFiles(files);
        }}
      />
      {photos.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          {photos.map((ph, i) => (
            <div key={ph.url} className="space-y-1.5 rounded-2xl bg-card p-2 ring-1 ring-line">
              <div className="relative flex aspect-[3/4] items-center justify-center overflow-hidden rounded-xl bg-accent-soft">
                {/* eslint-disable-next-line @next/next/no-img-element -- a local photo preview */}
                <img src={ph.url} alt={`עמוד ${i + 1}`} className="max-h-full max-w-full object-contain transition-transform" style={{ transform: `rotate(${ph.rotate}deg) scale(${ph.rotate % 180 ? 0.75 : 1})` }} />
                <span className="absolute start-1.5 top-1.5 rounded-full bg-card/90 px-2 py-0.5 text-xs font-semibold">עמוד {i + 1}</span>
              </div>
              <div className="flex justify-between gap-1 text-lg">
                <button disabled={busy || i === 0} onClick={() => move(i, -1)} className="h-9 flex-1 rounded-lg bg-accent-soft disabled:opacity-30" aria-label="להקדים">
                  →
                </button>
                <button disabled={busy} onClick={() => setPhotos((p) => p.map((x, j) => (j === i ? { ...x, rotate: (x.rotate + 90) % 360 } : x)))} className="h-9 flex-1 rounded-lg bg-accent-soft" aria-label="לסובב">
                  ↻
                </button>
                <button disabled={busy || i === photos.length - 1} onClick={() => move(i, 1)} className="h-9 flex-1 rounded-lg bg-accent-soft disabled:opacity-30" aria-label="לאחר">
                  ←
                </button>
                <button disabled={busy} onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))} className="h-9 flex-1 rounded-lg bg-accent-soft" aria-label="להסיר">
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <button className={btn.soft + " w-full"} disabled={busy || photos.length >= 8} onClick={() => input.current?.click()}>
        {photos.length ? "➕ עוד עמוד" : "📷 צילום או בחירת תמונה"}
      </button>
      <input className={field} placeholder="שם היצירה (לא חובה)" value={title} onChange={(e) => setTitle(e.target.value)} disabled={busy} />

      <button className={btn.primary + " w-full"} disabled={busy || !photos.length || !ready} onClick={() => void scan()}>
        {busy ? "קורא..." : photos.length > 1 ? `לקרוא ${photos.length} עמודים` : "לקרוא את התווים"}
      </button>

      {busy && (
        <div className="space-y-2 rounded-2xl bg-card p-4 text-center ring-1 ring-line">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-accent-soft border-t-accent" />
          <p className="font-medium">
            {stage.kind === "uploading" && `מעלה את התמונות: עמוד ${stage.page} מתוך ${stage.pages}`}
            {stage.kind === "queued" && (online === false ? "מחכה שהמחשב עם הסורק יידלק..." : "מפעיל את הסורק...")}
            {stage.kind === "reading" && `קורא את התווים: עמוד ${stage.page} מתוך ${stage.pages}`}
          </p>
          {stage.kind === "reading" && (
            <div className="h-2 overflow-hidden rounded-full bg-accent-soft">
              <div className="h-full bg-accent transition-all" style={{ width: `${((stage.page - 0.5) / stage.pages) * 100}%` }} />
            </div>
          )}
          <p className="text-sm text-muted">
            {stage.kind === "reading" && stage.engine === "ai" ? "בערך דקה-שתיים לכל עמוד. המסך נשאר דולק, כדאי לא לצאת מהמסך הזה." : "בסך הכול בערך 2-3 דקות (ועוד חצי דקה לכל עמוד נוסף). אפשר להשאיר את המסך פתוח."}
          </p>
          {waitNote && <p className="rounded-xl bg-amber-50 p-2 text-sm text-amber-900">{waitNote}</p>}
          {slow && stage.kind === "queued" && engines?.ai && (
            <div className="space-y-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              <p>הסורק עוד לא התחיל (אולי GitHub חוסם אותו כרגע).</p>
              <button className={btn.soft + " w-full"} onClick={() => (switchToAi.current = true)}>
                🤖 לקרוא עם AI במקום
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="space-y-2 rounded-xl bg-red-50 p-3 text-center text-red-800">
          <p>{error}</p>
          {scanId && engines?.ai && canRetry && (
            <button className={btn.soft + " w-full"} onClick={() => void retry()}>
              {/GitHub/.test(error) ? "🤖 לקרוא את אותן תמונות עם AI" : "לנסות שוב מאותו עמוד"}
            </button>
          )}
        </div>
      )}
      <Link href="/pieces" className="block text-center text-sm text-muted">
        ביטול
      </Link>
    </main>
  );
}
