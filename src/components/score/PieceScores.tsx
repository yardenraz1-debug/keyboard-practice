"use client";

// The score files of a piece: open one in the player, add or remove files.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { UploadScoreButton } from "./UploadScoreButton";
import { ActionSheet } from "../ActionSheet";
import { btn } from "../ui";
import { api } from "@/lib/client/api";
import { useLongPress } from "@/lib/client/longPress";
import { FORMAT_LABEL, type ScoreInfo } from "@/lib/client/score/upload";

export function PieceScores({ pieceId }: { pieceId: string }) {
  const router = useRouter();
  const [scores, setScores] = useState<ScoreInfo[] | null>(null);
  const [menu, setMenu] = useState<ScoreInfo | null>(null);
  const press = useLongPress<ScoreInfo>((s) => setMenu(s));

  useEffect(() => {
    api<{ scores: ScoreInfo[] }>(`/api/scores?pieceId=${pieceId}`)
      .then((r) => setScores(r.scores))
      .catch(() => setScores([]));
  }, [pieceId]);

  return (
    <section className="space-y-2">
      <h2 className="text-lg font-bold">🎼 תווים</h2>
      {scores?.map((s) => {
        const lp = press(s);
        return (
          <Link
            key={s.id}
            href={`/s/${s.id}`}
            {...lp.props}
            onClick={(e) => lp.wasLong() && e.preventDefault()}
            data-press
            className="flex min-w-0 items-center gap-3 rounded-2xl bg-accent px-4 py-3.5 text-on-accent shadow-sm active:opacity-90"
          >
            <span className="text-2xl">▶</span>
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">{s.title}</div>
              <div className="text-sm opacity-80">{s.format === "midi" ? "מקלדת מנגנת" : "תווים חיים + מקלדת"} · {FORMAT_LABEL[s.format]}</div>
            </div>
          </Link>
        );
      })}
      {menu && (
        <ActionSheet
          title={menu.title}
          subtitle={FORMAT_LABEL[menu.format]}
          onClose={() => setMenu(null)}
          actions={[
            { icon: "▶", label: "פתיחה בנגן", onSelect: () => router.push(`/s/${menu.id}`) },
            {
              icon: "🗑",
              label: "מחיקת הקובץ",
              danger: `למחוק את קובץ התווים "${menu.title}"? היצירה והקטעים נשארים.`,
              onSelect: async () => {
                await api(`/api/scores/${menu.id}`, { method: "DELETE" });
                setScores((list) => list?.filter((x) => x.id !== menu.id) ?? null);
              },
            },
          ]}
        />
      )}
      <UploadScoreButton
        pieceId={pieceId}
        className={btn.ghost + " w-full"}
        label={scores?.length ? "➕ עוד קובץ תווים" : "➕ הוספת קובץ תווים (MusicXML / MIDI)"}
        onDone={(s) => router.push(`/s/${s.id}`)}
      />
    </section>
  );
}
