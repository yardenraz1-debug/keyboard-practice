"use client";

// The score files of a piece: open one in the player, add or remove files.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { UploadScoreButton } from "./UploadScoreButton";
import { btn } from "../ui";
import { api } from "@/lib/client/api";
import { FORMAT_LABEL, type ScoreInfo } from "@/lib/client/score/upload";

export function PieceScores({ pieceId }: { pieceId: string }) {
  const router = useRouter();
  const [scores, setScores] = useState<ScoreInfo[] | null>(null);
  const [asking, setAsking] = useState<string | null>(null);

  useEffect(() => {
    api<{ scores: ScoreInfo[] }>(`/api/scores?pieceId=${pieceId}`)
      .then((r) => setScores(r.scores))
      .catch(() => setScores([]));
  }, [pieceId]);

  return (
    <section className="space-y-2">
      <h2 className="text-lg font-bold">🎼 תווים</h2>
      {scores?.map((s) => (
        <div key={s.id} className="flex items-center gap-2">
          <Link href={`/s/${s.id}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl bg-accent px-4 py-3.5 text-white shadow-sm active:opacity-90">
            <span className="text-2xl">▶</span>
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">{s.title}</div>
              <div className="text-sm opacity-80">{s.format === "midi" ? "מקלדת מנגנת" : "תווים חיים + מקלדת"} · {FORMAT_LABEL[s.format]}</div>
            </div>
          </Link>
          {asking === s.id ? (
            <button
              className="shrink-0 rounded-xl bg-red-600 px-3 py-3 text-sm font-semibold text-white"
              onClick={async () => {
                await api(`/api/scores/${s.id}`, { method: "DELETE" });
                setScores((list) => list?.filter((x) => x.id !== s.id) ?? null);
                setAsking(null);
              }}
            >
              למחוק?
            </button>
          ) : (
            <button aria-label="מחיקת הקובץ" className="shrink-0 rounded-xl px-3 py-3 text-lg active:bg-accent-soft" onClick={() => setAsking(s.id)}>
              🗑
            </button>
          )}
        </div>
      ))}
      <UploadScoreButton
        pieceId={pieceId}
        className={btn.ghost + " w-full"}
        label={scores?.length ? "➕ עוד קובץ תווים" : "➕ הוספת קובץ תווים (MusicXML / MIDI)"}
        onDone={(s) => router.push(`/s/${s.id}`)}
      />
    </section>
  );
}
