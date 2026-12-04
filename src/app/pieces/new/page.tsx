"use client";

// New piece: name, composer, and (optional) its sections: by bars, by names, or later.

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { btn, field, Tabs, TopBar } from "@/components/ui";
import { api, ApiError } from "@/lib/client/api";
import { barSections, linesToNames, type PieceWithSections } from "@/lib/practice";

type Mode = "bars" | "names" | "later";

export default function NewPiecePage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [composer, setComposer] = useState("");
  const [mode, setMode] = useState<Mode>("bars");
  const [bars, setBars] = useState("");
  const [per, setPer] = useState("8");
  const [names, setNames] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sections = useMemo(() => {
    if (mode === "bars") return barSections(Number(bars), Number(per));
    if (mode === "names") return linesToNames(names);
    return [];
  }, [mode, bars, per, names]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ piece: PieceWithSections }>("/api/pieces", { body: { title, composer, sections } });
      router.replace(`/p/${r.piece.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "שגיאה");
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-5 px-4 pb-8 safe-bottom">
      <TopBar back="/pieces" title="יצירה חדשה" />

      <div className="space-y-3">
        <input className={field} placeholder="שם היצירה (למשל: Für Elise)" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        <input className={field} placeholder="מלחין/ה או אמן/ית (לא חובה)" value={composer} onChange={(e) => setComposer(e.target.value)} />
      </div>

      <section className="space-y-3">
        <h2 className="font-semibold">חלוקה לקטעים</h2>
        <Tabs<Mode>
          value={mode}
          onChange={setMode}
          items={[
            ["bars", "לפי תיבות"],
            ["names", "לפי שמות"],
            ["later", "אחר כך"],
          ]}
        />
        {mode === "bars" && (
          <div className="flex items-center gap-2 text-[16px]">
            <input className={field + " w-24 text-center"} inputMode="numeric" placeholder="32" value={bars} onChange={(e) => setBars(e.target.value.replace(/\D/g, ""))} />
            <span className="shrink-0">תיבות, כל</span>
            <input className={field + " w-20 text-center"} inputMode="numeric" value={per} onChange={(e) => setPer(e.target.value.replace(/\D/g, ""))} />
            <span className="shrink-0">לקטע</span>
          </div>
        )}
        {mode === "names" && (
          <textarea
            className={field + " min-h-36"}
            placeholder={"קטע בכל שורה, למשל:\nפתיחה\nבית\nפזמון\nסיום"}
            value={names}
            onChange={(e) => setNames(e.target.value)}
          />
        )}
        {mode === "later" && <p className="text-[15px] text-muted">אפשר להוסיף קטעים בכל זמן מתוך דף היצירה.</p>}
        {sections.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {sections.slice(0, 24).map((s, i) => (
              <span key={i} className="rounded-full bg-accent-soft px-3 py-1 text-sm">
                {s}
              </span>
            ))}
            {sections.length > 24 && <span className="px-2 py-1 text-sm text-muted">ועוד {sections.length - 24}</span>}
          </div>
        )}
      </section>

      {error && <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>}

      <button className={btn.primary + " w-full"} disabled={busy || !title.trim()} onClick={() => void save()}>
        {busy ? "שומר..." : sections.length ? `שמירה (${sections.length} קטעים)` : "שמירה"}
      </button>
    </main>
  );
}
