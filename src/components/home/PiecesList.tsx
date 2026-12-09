"use client";

// "היצירות שלי": her pieces by status, the score library, photos and files of sheet music, long press
// for a menu (open, practice, status, rename, delete).

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type SetStateAction, useEffect, useState } from "react";
import { ActionSheet } from "@/components/ActionSheet";
import { PieceCard } from "@/components/PieceCard";
import { UploadScoreButton } from "@/components/score/UploadScoreButton";
import { btn, Loading } from "@/components/ui";
import { api } from "@/lib/client/api";
import { useLongPress } from "@/lib/client/longPress";
import { PIECE_LABEL, type PieceStatus, type PieceSummary } from "@/lib/practice";

// Kept while the app is open, so coming back to the tab shows the list at once (then it refreshes).
let lastPieces: PieceSummary[] | null = null;

export function PiecesList() {
  const router = useRouter();
  const [pieces, setPiecesState] = useState<PieceSummary[] | null>(lastPieces);
  const setPieces = (v: SetStateAction<PieceSummary[] | null>) =>
    setPiecesState((cur) => (lastPieces = typeof v === "function" ? v(cur) : v));
  const [error, setError] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [menu, setMenu] = useState<PieceSummary | null>(null);
  const [songsAtWork, setSongsAtWork] = useState<{ id: string; title: string | null }[]>([]);
  const press = useLongPress<PieceSummary>((p) => setMenu(p));
  const patchPiece = async (id: string, body: Record<string, unknown>) => {
    await api(`/api/pieces/${id}`, { method: "PATCH", body });
    const r = await api<{ pieces: PieceSummary[] }>("/api/pieces");
    setPieces(r.pieces);
  };
  useEffect(() => {
    // Songs being turned into notes: show them, and refresh the list when one has just become a piece.
    api<{ scans: { id: string; title: string | null; status: string; createdAt: string }[] }>("/api/audio")
      .then((r) => {
        setSongsAtWork(r.scans.filter((x) => x.status === "queued" || x.status === "saving"));
        if (r.scans.some((x) => x.status === "done" && Date.now() - new Date(x.createdAt).getTime() < 86400_000))
          api<{ pieces: PieceSummary[] }>("/api/pieces").then((p) => setPieces(p.pieces)).catch(() => undefined);
      })
      .catch(() => undefined);
    api<{ pieces: PieceSummary[] }>("/api/pieces")
      .then((r) => setPieces(r.pieces))
      .catch((e) => setError((e as Error).message));
  }, []);

  if (error) return <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>;
  if (!pieces) return <Loading />;

  const groups: PieceStatus[] = showArchived ? ["learning", "repertoire", "archived"] : ["learning", "repertoire"];
  const archived = pieces.filter((p) => p.status === "archived").length;

  return (
    <section className="space-y-3">
      <Link href="/library" className="flex items-center gap-3 rounded-2xl bg-accent-soft px-4 py-4 active:opacity-80">
        <span className="text-3xl">🔎</span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">ספריית יצירות</div>
          <div className="text-sm text-muted">מוצרט, לאליזה, קאנון, שופן ועוד: נפתח ישר עם תווים חיים</div>
        </div>
        <span className="text-xl text-accent">←</span>
      </Link>
      <div className="grid grid-cols-2 gap-2">
        <Link href="/scan" className={btn.ghost + " text-[15px]"}>
          📷 צילום תווים
        </Link>
        <UploadScoreButton className={btn.ghost + " w-full text-[15px]"} label="📂 קובץ תווים" onDone={(s) => router.push(`/s/${s.id}`)} />
        <Link href="/audio" className={btn.ghost + " col-span-2 text-[15px]"}>
          🎧 תווים משיר (חלק הפסנתר)
        </Link>
      </div>
      {songsAtWork.map((x) => (
        <Link key={x.id} href="/audio" className="flex items-center gap-3 rounded-2xl bg-card p-3 ring-1 ring-line active:bg-accent-soft">
          <span className="h-5 w-5 shrink-0 animate-spin rounded-full border-[3px] border-accent-soft border-t-accent" />
          <span className="min-w-0 flex-1 truncate text-[15px]">
            🎧 {x.title ?? "שיר"}: כותב את התווים...
          </span>
        </Link>
      ))}
      {pieces.length === 0 && (
        <Link href="/pieces/new" className="block rounded-2xl border-2 border-dashed border-line p-6 text-center text-muted">
          <div className="text-3xl">🎼</div>
          <div className="mt-1 font-medium">עוד אין יצירות</div>
          <div className="text-sm">אפשר להוסיף יצירה ולחלק אותה לקטעים</div>
        </Link>
      )}
      {groups.map((g) => {
        const list = pieces.filter((p) => p.status === g);
        if (!list.length) return null;
        return (
          <div key={g} className="space-y-2">
            {(g !== "learning" || groups.some((x) => x !== "learning" && pieces.some((p) => p.status === x))) && (
              <h3 className="pt-1 text-sm font-semibold text-muted">{PIECE_LABEL[g]}</h3>
            )}
            {list.map((p) => {
              const lp = press(p);
              return <PieceCard key={p.id} piece={p} extra={{ ...lp.props, onClick: (e) => lp.wasLong() && e.preventDefault() }} />;
            })}
          </div>
        );
      })}
      {archived > 0 && (
        <button className="w-full py-2 text-sm text-muted" onClick={() => setShowArchived((v) => !v)}>
          {showArchived ? "הסתרת הארכיון" : `בארכיון (${archived})`}
        </button>
      )}
      {menu && (
        <ActionSheet
          title={menu.title}
          subtitle={menu.composer}
          onClose={() => setMenu(null)}
          actions={[
            { icon: "📖", label: "פתיחה", onSelect: () => router.push(`/p/${menu.id}`) },
            { icon: "⏱️", label: "לתרגל את היצירה", onSelect: () => router.push(`/practice?piece=${menu.id}`) },
            menu.status !== "learning" && { icon: "📚", label: "להחזיר ללמידה", onSelect: () => patchPiece(menu.id, { status: "learning" }) },
            menu.status !== "repertoire" && { icon: "⭐", label: "לרפרטואר (למדתי, לשמור על זה)", onSelect: () => patchPiece(menu.id, { status: "repertoire" }) },
            menu.status !== "archived" && { icon: "📦", label: "לארכיון", onSelect: () => patchPiece(menu.id, { status: "archived" }) },
            {
              icon: "🗑",
              label: "מחיקה",
              danger: `למחוק את "${menu.title}" עם כל הקטעים שלה?`,
              onSelect: async () => {
                await api(`/api/pieces/${menu.id}`, { method: "DELETE" });
                setPieces((list) => list?.filter((x) => x.id !== menu.id) ?? null);
              },
            },
          ]}
          rename={{
            fields: [
              { key: "title", label: "שם היצירה", value: menu.title, required: true },
              { key: "composer", label: "מלחין", value: menu.composer ?? "" },
            ],
            onSave: (v) => patchPiece(menu.id, { title: v.title, composer: v.composer }),
          }}
        />
      )}
    </section>
  );
}
