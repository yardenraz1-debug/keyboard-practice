"use client";

// Photograph sheet music: the pages are uploaded one by one, then the scanner (homr, run by a GitHub Actions
// job) reads them into notes; the result opens in the live notes player.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { btn, field, TopBar } from "@/components/ui";
import { api, ApiError, type Me } from "@/lib/client/api";
import { photoForScan } from "@/lib/client/images";

type Stage = { kind: "idle" } | { kind: "uploading"; page: number; pages: number } | { kind: "queued" } | { kind: "reading"; page: number; pages: number };

interface ScanStatus {
  id: string;
  status: "uploading" | "queued" | "running" | "done" | "error";
  page: number;
  pages: number;
  error: string | null;
  scoreId: string | null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function ScanPage() {
  const router = useRouter();
  const [scanner, setScanner] = useState<boolean | undefined>(undefined);
  const [online, setOnline] = useState<boolean | null>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const [title, setTitle] = useState("");
  const [stage, setStage] = useState<Stage>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const cancelled = useRef(false);

  useEffect(() => {
    api<Me>("/api/me")
      .then((m) => {
        setScanner(!!m.scanner);
        setOnline(m.scannerOnline ?? null);
      })
      .catch(() => setScanner(false));
    return () => {
      cancelled.current = true;
    };
  }, []);

  async function scan() {
    setError(null);
    cancelled.current = false;
    try {
      // 1. The pages, one by one (each well under Vercel's upload limit).
      const { scan } = await api<{ scan: ScanStatus }>("/api/scans", { body: { pages: photos.length, title } });
      for (let i = 0; i < photos.length; i++) {
        setStage({ kind: "uploading", page: i + 1, pages: photos.length });
        const blob = await photoForScan(photos[i]);
        const res = await fetch(`/api/scans/${scan.id}/pages/${i + 1}`, { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: blob });
        if (!res.ok) throw new ApiError(((await res.json().catch(() => ({}))) as { error?: string }).error || "העלאת העמוד נכשלה", res.status);
        if (cancelled.current) return;
      }
      // 2. Hand it to the scanner, then follow its progress.
      await api(`/api/scans/${scan.id}/start`, { body: {} });
      setStage({ kind: "queued" });
      for (;;) {
        await sleep(4000);
        if (cancelled.current) return;
        let s: ScanStatus;
        try {
          s = (await api<{ scan: ScanStatus }>(`/api/scans/${scan.id}`)).scan;
        } catch (e) {
          if (e instanceof ApiError && e.reason === "offline") continue;
          throw e;
        }
        if (s.status === "queued") setStage({ kind: "queued" });
        if (s.status === "running") setStage({ kind: "reading", page: Math.max(1, s.page), pages: s.pages });
        if (s.status === "error") throw new ApiError(s.error && !/homr|Traceback/i.test(s.error) ? s.error : "הסורק לא הצליח לקרוא את התווים. כדאי לצלם ישר מעל הדף, באור טוב, שהדף ימלא את התמונה.", 500);
        if (s.status === "done" && s.scoreId) {
          router.replace(`/s/${s.scoreId}`);
          return;
        }
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "שגיאה בסריקה");
      setStage({ kind: "idle" });
    }
  }

  const busy = stage.kind !== "idle";

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-5 px-4 pb-8 safe-bottom">
      <TopBar back="/pieces" title="📷 צילום תווים" />

      {scanner === false && (
        <div className="space-y-2 rounded-2xl bg-amber-50 p-4 text-[15px] text-amber-900">
          <p className="font-semibold">הסורק עוד לא מחובר</p>
          <p>צריך לחבר פעם אחת את הסורק החינמי (GitHub Actions): ההוראות בקובץ scanner/SETUP.md בפרויקט.</p>
          <p>בינתיים: אפליקציית PlayScore 2 יודעת לצלם תווים ולייצא MusicXML, ואת הקובץ אפשר לפתוח כאן ב&quot;📂 קובץ תווים&quot;.</p>
        </div>
      )}

      {scanner && online === false && (
        <p className="rounded-2xl bg-amber-50 p-4 text-[15px] text-amber-900">המחשב עם הסורק כבוי או לא מחובר כרגע. אפשר לסרוק בכל זאת: הסריקה תחכה ותסתיים כשהמחשב יידלק.</p>
      )}

      <section className="space-y-2 text-[15px] text-muted">
        <p>מצלמים דף תווים מודפס, והאפליקציה הופכת אותו לתווים חיים: עם צליל, סמן וחזרה על תיבות.</p>
        <ul className="list-disc space-y-1 ps-5">
          <li>לצלם ישר מעל הדף, באור טוב, בלי צל</li>
          <li>שהדף ימלא את התמונה ויהיה חד</li>
          <li>יצירה של כמה עמודים: כל עמוד בצילום נפרד, לפי הסדר</li>
          <li>בערך תו אחד מכל עשרה עלול לצאת לא נכון, אז כדאי להקשיב ולבדוק</li>
        </ul>
      </section>

      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          setPhotos((p) => [...p, ...files].slice(0, 8));
        }}
      />
      {photos.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {photos.map((f, i) => (
            <button key={i} disabled={busy} className="rounded-xl bg-accent-soft px-3 py-2 text-sm" onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))}>
              📄 עמוד {i + 1} ✕
            </button>
          ))}
        </div>
      )}
      <button className={btn.soft + " w-full"} disabled={busy || photos.length >= 8} onClick={() => input.current?.click()}>
        {photos.length ? "➕ עוד עמוד" : "📷 צילום או בחירת תמונה"}
      </button>
      <input className={field} placeholder="שם היצירה (לא חובה)" value={title} onChange={(e) => setTitle(e.target.value)} disabled={busy} />

      <button className={btn.primary + " w-full"} disabled={busy || !photos.length || !scanner} onClick={() => void scan()}>
        {busy ? "סורק..." : photos.length > 1 ? `סריקת ${photos.length} עמודים` : "סריקה"}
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
          <p className="text-sm text-muted">בסך הכול בערך 2-3 דקות (ועוד חצי דקה לכל עמוד נוסף). אפשר להשאיר את המסך פתוח.</p>
        </div>
      )}

      {error && <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>}
      <Link href="/pieces" className="block text-center text-sm text-muted">
        ביטול
      </Link>
    </main>
  );
}
