"use client";

// Edit a section: status (one tap), target tempo, name, notes, delete.

import Link from "next/link";
import { useEffect, useState } from "react";
import { ConfirmButton } from "./ConfirmButton";
import { Spark } from "./practice/Stats";
import { Sheet } from "./Sheet";
import { btn, field } from "./ui";
import { api, ApiError } from "@/lib/client/api";
import { tempoHistory, type PracticeSession } from "@/lib/practiceStats";
import { BPM_MAX, BPM_MIN, SECTION_LABEL, SECTION_STATUSES, SECTION_STYLE, parseBpm, type PieceWithSections, type Section, type SectionStatus } from "@/lib/practice";

export function SectionSheet({ section, onChange, onClose }: { section: Section; onChange: (p: PieceWithSections) => void; onClose: () => void }) {
  const [name, setName] = useState(section.name);
  const [bpm, setBpm] = useState(section.target_bpm ? String(section.target_bpm) : "");
  const [notes, setNotes] = useState(section.notes ?? "");
  const [status, setStatus] = useState<SectionStatus>(section.status);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tempos, setTempos] = useState<{ at: string; bpm: number }[]>([]);

  // Her tempo over time on this section (from the practice timer).
  useEffect(() => {
    api<{ sessions: PracticeSession[] }>(`/api/practice?sectionId=${section.id}`)
      .then((r) => setTempos(tempoHistory(r.sessions, section.id)))
      .catch(() => {});
  }, [section.id]);

  async function patch(body: Record<string, unknown>, close = false) {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ piece: PieceWithSections }>(`/api/sections/${section.id}`, { method: "PATCH", body });
      onChange(r.piece);
      if (close) onClose();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "שגיאה");
    } finally {
      setBusy(false);
    }
  }

  const bpmValue = parseBpm(bpm);
  const dirty = name.trim() !== section.name || (bpmValue ?? null) !== section.target_bpm || (notes.trim() || null) !== (section.notes ?? null);
  const step = (d: number) => {
    const cur = parseBpm(bpm) ?? 80;
    setBpm(String(Math.min(BPM_MAX, Math.max(BPM_MIN, cur + d))));
  };

  return (
    <Sheet title={section.name} onClose={onClose}>
      <div className="space-y-5">
        <div className="space-y-2">
          <div className="font-semibold">איך זה הולך?</div>
          <div className="grid grid-cols-2 gap-2">
            {SECTION_STATUSES.map((s) => (
              <button
                key={s}
                disabled={busy}
                onClick={() => {
                  setStatus(s);
                  void patch({ status: s });
                }}
                className={`rounded-2xl py-3.5 text-[16px] font-medium transition ${SECTION_STYLE[s]} ${status === s ? "ring-2 ring-accent" : "opacity-70"}`}
              >
                {SECTION_LABEL[s]}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 rounded-2xl bg-accent-soft p-3">
          <div className="text-[15px]">
            {section.current_bpm ? `🥁 הגעת ל-${section.current_bpm} BPM` : "🥁 עוד אין טמפו שמור מהמטרונום"}
            {section.target_bpm ? ` · 🎯 יעד ${section.target_bpm}` : ""}
          </div>
          {tempos.length >= 2 && <Spark values={tempos.map((x) => x.bpm)} goal={section.target_bpm} />}
          <Link href={`/practice?section=${section.id}`} className={btn.primary + " w-full py-3"}>
            ⏱️ לתרגל את הקטע עכשיו
          </Link>
        </div>

        <div className="space-y-2">
          <div className="font-semibold">🎯 טמפו יעד (BPM)</div>
          <div className="flex items-center gap-2">
            <button className={btn.soft + " w-14"} onClick={() => step(-5)} aria-label="פחות 5">
              -5
            </button>
            <input
              className={field + " text-center text-xl"}
              inputMode="numeric"
              placeholder="לא נקבע"
              value={bpm}
              onChange={(e) => setBpm(e.target.value.replace(/\D/g, "").slice(0, 3))}
            />
            <button className={btn.soft + " w-14"} onClick={() => step(5)} aria-label="ועוד 5">
              +5
            </button>
          </div>
          {bpm && bpmValue === undefined && <p className="text-sm text-red-700">בין {BPM_MIN} ל-{BPM_MAX}</p>}
        </div>

        <div className="space-y-2">
          <div className="font-semibold">שם הקטע</div>
          <input className={field} value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        <div className="space-y-2">
          <div className="font-semibold">הערות</div>
          <textarea className={field + " min-h-24"} placeholder="למשל: אצבוע ביד שמאל, להאט בתיבה 12" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>

        {error && <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>}

        <button
          className={btn.primary + " w-full"}
          disabled={busy || !dirty || !name.trim() || bpmValue === undefined}
          onClick={() => void patch({ name, target_bpm: bpmValue, notes }, true)}
        >
          שמירה
        </button>

        <ConfirmButton
          label="מחיקת הקטע"
          confirm="כן, למחוק"
          disabled={busy}
          onConfirm={async () => {
            setBusy(true);
            try {
              const r = await api<{ piece: PieceWithSections }>(`/api/sections/${section.id}`, { method: "DELETE" });
              onChange(r.piece);
              onClose();
            } catch (e) {
              setError(e instanceof ApiError ? e.message : "שגיאה");
              setBusy(false);
            }
          }}
        />
      </div>
    </Sheet>
  );
}
