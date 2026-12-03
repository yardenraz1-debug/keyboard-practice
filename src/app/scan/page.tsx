"use client";

// Photograph sheet music: the photos go straight from the phone to the scanner (homr on a free Hugging Face
// Space, OMR_URL), which reads the notes into MusicXML; the result opens in the live notes player.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { btn, field, TopBar } from "@/components/ui";
import { api, ApiError, type Me } from "@/lib/client/api";
import { photoForScan } from "@/lib/client/images";
import { uploadScore } from "@/lib/client/score/upload";

type Stage = { kind: "idle" } | { kind: "waking"; since: number } | { kind: "queued" } | { kind: "reading"; page: number; pages: number } | { kind: "saving" };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function ScanPage() {
  const router = useRouter();
  const [scanner, setScanner] = useState<string | null | undefined>(undefined);
  const [photos, setPhotos] = useState<File[]>([]);
  const [title, setTitle] = useState("");
  const [stage, setStage] = useState<Stage>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const cancelled = useRef(false);

  useEffect(() => {
    api<Me>("/api/me")
      .then((m) => setScanner(m.scanner ?? null))
      .catch(() => setScanner(null));
    return () => {
      cancelled.current = true;
    };
  }, []);

  async function scan() {
    if (!scanner) return;
    setError(null);
    cancelled.current = false;
    try {
      const form = new FormData();
      const blobs = await Promise.all(photos.map(photoForScan));
      blobs.forEach((b, i) => form.append("pages", b, `page${i + 1}.jpg`));

      // A free Space sleeps when unused: the first request wakes it (a minute or two). Keep trying.
      let id: string | null = null;
      const start = Date.now();
      while (!id) {
        try {
          const res = await fetch(`${scanner}/scan`, { method: "POST", body: form });
          if (res.ok) {
            id = ((await res.json()) as { id: string }).id;
            break;
          }
          if (res.status === 400) throw new ApiError("התמונות לא התקבלו (עד 8 עמודים, עד 12MB כל אחד)", 400);
        } catch (e) {
          if (e instanceof ApiError) throw e;
        }
        if (Date.now() - start > 5 * 60_000) throw new ApiError("הסורק לא עונה. אפשר לנסות שוב בעוד כמה דקות.", 503);
        setStage({ kind: "waking", since: start });
        await sleep(8000);
        if (cancelled.current) return;
      }
      setStage({ kind: "queued" });

      // Wait for the result.
      for (;;) {
        await sleep(3000);
        if (cancelled.current) return;
        let r: { status: string; page: number; pages: number; musicxml?: string; error?: string } | null = null;
        try {
          const res = await fetch(`${scanner}/scan/${id}`);
          if (res.status === 404) throw new ApiError("הסריקה אבדה (אולי הסורק התחיל מחדש). אפשר לנסות שוב.", 404);
          if (res.ok) r = await res.json();
        } catch (e) {
          if (e instanceof ApiError) throw e;
        }
        if (!r) continue;
        if (r.status === "queued") setStage({ kind: "queued" });
        if (r.status === "running") setStage({ kind: "reading", page: r.page, pages: r.pages });
        if (r.status === "error") throw new ApiError("הסורק לא הצליח לקרוא את התווים. כדאי לצלם ישר מעל הדף, באור טוב, שהדף ימלא את התמונה.", 500);
        if (r.status === "done" && r.musicxml) {
          setStage({ kind: "saving" });
          const name = `${(title.trim() || "תווים מצולמים").replace(/[\\/:*?"<>|]/g, " ")}.musicxml`;
          const score = await uploadScore(new File([r.musicxml], name, { type: "application/xml" }), undefined, "scan");
          router.replace(`/s/${score.id}`);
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
      <TopBar back="/" title="📷 צילום תווים" />

      {scanner === null && (
        <div className="space-y-2 rounded-2xl bg-amber-50 p-4 text-[15px] text-amber-900">
          <p className="font-semibold">הסורק עוד לא מחובר</p>
          <p>צריך להקים פעם אחת את שרת הסריקה החינמי (Hugging Face) ולהוסיף את הכתובת שלו ב-Vercel בשם OMR_URL. ההוראות בקובץ omr-space/SETUP.md בפרויקט.</p>
          <p>בינתיים: אפליקציית PlayScore 2 יודעת לצלם תווים ולייצא MusicXML, ואת הקובץ אפשר לפתוח כאן ב&quot;📂 קובץ תווים&quot;.</p>
        </div>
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
            {stage.kind === "waking" && "מעיר את הסורק... (אחרי הפסקה זה לוקח דקה-שתיים)"}
            {stage.kind === "queued" && "בתור לסריקה..."}
            {stage.kind === "reading" && `קורא את התווים: עמוד ${stage.page} מתוך ${stage.pages}`}
            {stage.kind === "saving" && "שומר..."}
          </p>
          {stage.kind === "reading" && (
            <div className="h-2 overflow-hidden rounded-full bg-accent-soft">
              <div className="h-full bg-accent transition-all" style={{ width: `${((stage.page - 0.5) / stage.pages) * 100}%` }} />
            </div>
          )}
          <p className="text-sm text-muted">בערך חצי דקה עד דקה לכל עמוד. אפשר להשאיר את המסך פתוח.</p>
        </div>
      )}

      {error && <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>}
      <Link href="/" className="block text-center text-sm text-muted">
        ביטול
      </Link>
    </main>
  );
}
