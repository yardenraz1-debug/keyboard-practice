"use client";

// Songs -> piano sheet. She picks a song file; the phone finds its beat, uploads it, and MVSEP pulls out
// the piano and writes its notes (Transkun). The app turns them into a two-hand sheet in her pieces.
// The work goes on without the phone: when it's done the piece is there (and this screen shows it).

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { btn, field, Loading, TopBar } from "@/components/ui";
import { api, ApiError, type Me } from "@/lib/client/api";
import { songBeats, uploadTo, type SongBeats } from "@/lib/client/songBeats";

interface AudioScan {
  id: string;
  title: string | null;
  status: "uploading" | "queued" | "saving" | "done" | "error";
  error: string | null;
  progress: { state?: string; order?: number; queue?: number; bpm?: number; measures?: number; notes?: number } | null;
  scoreId: string | null;
  createdAt: string;
}

type Step = { kind: "idle" } | { kind: "analyzing"; p: number } | { kind: "uploading"; p: number } | { kind: "sending" };

const working = (s: AudioScan) => s.status === "queued" || s.status === "saving";

function stateText(s: AudioScan): string {
  const st = s.progress?.state;
  if (s.status === "saving" || st === "saving") return "מסדר את התווים בדף...";
  if (st === "processing" || st === "distributing" || st === "merging") return "MVSEP מפריד את הפסנתר וכותב את התווים...";
  const place = s.progress?.order;
  return `ממתין בתור ב-MVSEP${place ? ` (מקום ${place})` : ""}...`;
}

export default function AudioPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [recent, setRecent] = useState<AudioScan[] | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [pianoOnly, setPianoOnly] = useState(false);
  const [meter, setMeter] = useState<3 | 4>(4);
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const [scan, setScan] = useState<AudioScan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [noBeat, setNoBeat] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api<Me>("/api/me")
      .then(setMe)
      .catch((e) => setError((e as Error).message));
    api<{ scans: AudioScan[] }>("/api/audio")
      .then((r) => {
        setRecent(r.scans);
        const active = r.scans.find(working);
        if (active) setScan(active);
      })
      .catch(() => setRecent([]));
  }, []);

  // Follow the song while MVSEP works on it.
  useEffect(() => {
    if (!scan || !working(scan)) return;
    let stop = false;
    const t = setTimeout(async () => {
      try {
        const r = await api<{ scan: AudioScan }>(`/api/audio/${scan.id}`);
        if (stop) return;
        setScan(r.scan);
        setRecent((list) => (list ? [r.scan, ...list.filter((x) => x.id !== r.scan.id)] : [r.scan]));
      } catch {
        if (!stop) setScan({ ...scan }); // try again in a moment
      }
    }, 5000);
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, [scan]);

  function pick(f: File | undefined) {
    if (!f) return;
    setError(null);
    setFile(f);
    setTitle(f.name.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim());
  }

  async function start() {
    if (!file) return;
    setError(null);
    setNoBeat(false);
    try {
      // 1. The beat, on the phone (a format the phone can't decode still works: the notes give the beat).
      setStep({ kind: "analyzing", p: 0 });
      let beats: SongBeats | null = null;
      try {
        // (A very big file could be too much for the phone's memory: then the notes give the beat.)
        if (file.size > 30 * 1024 * 1024) throw new Error("big");
        beats = await songBeats(file, (p) => setStep({ kind: "analyzing", p }));
      } catch {
        setNoBeat(true);
      }
      if (beats && beats.duration > 600) {
        setError("השיר ארוך מ-10 דקות. בחשבון החינמי של MVSEP אפשר עד 10 דקות.");
        setStep({ kind: "idle" });
        return;
      }
      // 2. Upload the file straight to storage.
      setStep({ kind: "uploading", p: 0 });
      const r = await api<{ scan: AudioScan; upload: { url: string; contentType: string } }>("/api/audio", {
        body: { fileName: file.name, size: file.size, title: title.trim(), pianoOnly, beatsPerBar: meter },
      });
      try {
        await uploadTo(r.upload.url, file, r.upload.contentType, (p) => setStep({ kind: "uploading", p }));
      } catch {
        await api(`/api/audio/${r.scan.id}`, { method: "DELETE" }).catch(() => undefined);
        throw new ApiError("ההעלאה נכשלה. כדאי לבדוק את החיבור לאינטרנט ולנסות שוב.", 0);
      }
      // 3. Send it to MVSEP.
      setStep({ kind: "sending" });
      const s = await api<{ scan: AudioScan }>(`/api/audio/${r.scan.id}/start`, {
        body: { beats: beats?.beats ?? [], accents: beats?.accents ?? [], duration: beats?.duration },
      });
      setScan(s.scan);
      setRecent((list) => [s.scan, ...(list ?? []).filter((x) => x.id !== s.scan.id)]);
      setFile(null);
      setTitle("");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "משהו השתבש. אפשר לנסות שוב.");
    }
    setStep({ kind: "idle" });
  }

  if (!me || !recent) return <Loading />;
  const busy = step.kind !== "idle";
  const following = scan && working(scan);
  const pct = step.kind === "analyzing" || step.kind === "uploading" ? Math.round(step.p * 100) : 0;

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-5 px-4 pb-8 safe-bottom">
      <TopBar back="/pieces" title="🎧 תווים משיר" />

      {!me.audio && (
        <div className="space-y-2 rounded-2xl bg-amber-50 p-4 text-[15px] text-amber-900">
          <p className="font-semibold">תווים משיר עוד לא מוגדרים</p>
          <p>צריך חשבון חינמי ב-mvsep.com, ואת ה-API token שלו בהגדרות של Vercel בשם MVSEP_API_TOKEN.</p>
        </div>
      )}

      <section className="space-y-2 text-[15px] text-muted">
        <p>מעלים שיר, והאפליקציה כותבת את חלק הפסנתר שבו כדף תווים לשתי ידיים: גוללים, שומעים, עם סמן וחזרה על תיבות.</p>
        <ul className="list-disc space-y-1 ps-5">
          <li>קובץ שמע מהטלפון: MP3, M4A או WAV (שירים מאפליקציות סטרימינג אי אפשר)</li>
          <li>MVSEP מפריד את הפסנתר מהשיר וכותב את התווים. לוקח בדרך כלל כמה דקות, לפי התור</li>
          <li>אפשר לצאת מהמסך: כשהתווים מוכנים הם מחכים ביצירות שלי</li>
          <li>זו טיוטה: חלק מהתווים או מהקצב עלולים לצאת לא מדויקים, אז כדאי להקשיב ולהשוות</li>
        </ul>
      </section>

      {following && scan && (
        <div className="space-y-2 rounded-2xl bg-card p-4 text-center ring-1 ring-line">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-accent-soft border-t-accent" />
          <p className="font-medium">{scan.title ?? "שיר"}</p>
          <p className="text-[15px]">{stateText(scan)}</p>
          <p className="text-sm text-muted">אפשר לצאת מהמסך. התווים יחכו ביצירות שלי.</p>
        </div>
      )}

      {scan?.status === "done" && scan.scoreId && (
        <div className="space-y-3 rounded-2xl bg-green-50 p-4 text-center text-green-900">
          <p className="font-semibold">🎉 התווים של &quot;{scan.title ?? "השיר"}&quot; מוכנים</p>
          {scan.progress?.measures ? (
            <p className="text-sm">
              {scan.progress.measures} תיבות, טמפו {scan.progress.bpm}
            </p>
          ) : null}
          <Link href={`/s/${scan.scoreId}`} className={btn.primary + " w-full"}>
            לפתוח את התווים
          </Link>
        </div>
      )}

      {scan?.status === "error" && <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{scan.error ?? "משהו השתבש"}</p>}

      {!following && (
        <section className="space-y-3">
          <input ref={input} type="file" accept="audio/*,.mp3,.m4a,.wav,.flac,.ogg,.aac" className="hidden" onChange={(e) => {
              pick(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button className={btn.soft + " w-full"} disabled={busy || !me.audio} onClick={() => input.current?.click()}>
            {file ? `🎵 ${file.name}` : "🎵 בחירת שיר"}
          </button>
          {file && (
            <>
              <input className={field} placeholder="שם השיר" value={title} onChange={(e) => setTitle(e.target.value)} disabled={busy} />
              <div className="space-y-1.5">
                <div className="text-sm text-muted">משקל</div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      [4, "4/4", "רוב השירים"],
                      [3, "3/4", "ואלס"],
                    ] as const
                  ).map(([m, label, sub]) => (
                    <button key={m} disabled={busy} onClick={() => setMeter(m)} className={`rounded-2xl p-3 text-start ring-1 transition ${meter === m ? "bg-accent-soft ring-accent" : "bg-card ring-line"}`}>
                      <div className="font-semibold">{label}</div>
                      <div className="text-xs text-muted">{sub}</div>
                    </button>
                  ))}
                </div>
              </div>
              <label className="flex items-center gap-3 rounded-2xl bg-card p-3 ring-1 ring-line">
                <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={pianoOnly} onChange={(e) => setPianoOnly(e.target.checked)} disabled={busy} />
                <span className="text-[15px]">
                  בהקלטה יש רק פסנתר
                  <span className="block text-xs text-muted">בלי שירה וכלים אחרים (למשל קאבר בפסנתר). כך התווים מדויקים יותר</span>
                </span>
              </label>
              <button className={btn.primary + " w-full"} disabled={busy || !me.audio} onClick={() => void start()}>
                {busy ? "רגע..." : "להפוך לתווים"}
              </button>
            </>
          )}
          {busy && (
            <div className="space-y-2 rounded-2xl bg-card p-4 text-center ring-1 ring-line">
              <p className="font-medium">
                {step.kind === "analyzing" && "מקשיב לשיר ומוצא את הקצב..."}
                {step.kind === "uploading" && "מעלה את השיר..."}
                {step.kind === "sending" && "שולח ל-MVSEP..."}
              </p>
              {(step.kind === "analyzing" || step.kind === "uploading") && (
                <div className="h-2 overflow-hidden rounded-full bg-accent-soft">
                  <div className="h-full bg-accent transition-all" style={{ width: `${pct}%` }} />
                </div>
              )}
            </div>
          )}
          {noBeat && <p className="text-center text-sm text-muted">הטלפון לא הצליח לנתח את הקובץ, אז הקצב יימצא מהתווים עצמם.</p>}
          {error && <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>}
        </section>
      )}

      {recent.filter((r) => r.id !== scan?.id).length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-muted">שירים אחרונים</h2>
          {recent
            .filter((r) => r.id !== scan?.id)
            .map((r) => (
              <div key={r.id} className="flex items-center gap-3 rounded-2xl bg-card p-3 ring-1 ring-line">
                <span className="text-xl">{r.status === "done" ? "🎼" : r.status === "error" ? "⚠️" : "⏳"}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{r.title ?? "שיר"}</div>
                  <div className="truncate text-xs text-muted">{r.status === "done" ? "מוכן" : r.status === "error" ? r.error : working(r) ? stateText(r) : "לא הועלה עד הסוף"}</div>
                </div>
                {r.status === "done" && r.scoreId && (
                  <Link href={`/s/${r.scoreId}`} className="shrink-0 rounded-full bg-accent-soft px-3 py-1.5 text-sm font-medium">
                    לפתוח
                  </Link>
                )}
              </div>
            ))}
        </section>
      )}
    </main>
  );
}
