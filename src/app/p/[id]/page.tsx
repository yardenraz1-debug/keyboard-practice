"use client";

// A piece: its sections with status and target tempo. Tap a section to change it.

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { ActionSheet } from "@/components/ActionSheet";
import { AddSectionsSheet } from "@/components/AddSectionsSheet";
import { StatusBar } from "@/components/PieceCard";
import { PieceSheet } from "@/components/PieceSheet";
import { PieceScores } from "@/components/score/PieceScores";
import { SectionSheet } from "@/components/SectionSheet";
import { btn, Loading, TopBar } from "@/components/ui";
import { useApi } from "@/lib/client/useApi";
import { api } from "@/lib/client/api";
import { useLongPress } from "@/lib/client/longPress";
import { PIECE_LABEL, SECTION_LABEL, SECTION_STATUSES, SECTION_STYLE, emptyCounts, type PieceWithSections, type Section } from "@/lib/practice";

export default function PiecePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  // Kept while the app is open, and there before the screen slides in (useApi.ts).
  const loaded = useApi<{ piece: PieceWithSections }>(`/api/pieces/${id}`);
  const piece = loaded.data?.piece ?? null;
  const error = loaded.error;
  const setPiece = (p: PieceWithSections) => loaded.mutate({ piece: p });
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const [menu, setMenu] = useState<Section | null>(null);
  const press = useLongPress<Section>((s) => !ordering && setMenu(s));

  if (error)
    return (
      <main className="mx-auto w-full max-w-md flex-1 px-4">
        <TopBar back="/pieces" />
        <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>
      </main>
    );
  if (!piece) return <Loading />;

  const counts = emptyCounts();
  for (const s of piece.sections) counts[s.status]++;
  const section = piece.sections.find((s) => s.id === openSection) ?? null;

  async function move(index: number, by: -1 | 1) {
    if (!piece) return;
    const ids = piece.sections.map((s) => s.id);
    const j = index + by;
    if (j < 0 || j >= ids.length) return;
    [ids[index], ids[j]] = [ids[j], ids[index]];
    // Show the new order at once, then save it.
    const byId = new Map(piece.sections.map((s) => [s.id, s]));
    setPiece({ ...piece, sections: ids.map((x, i) => ({ ...byId.get(x)!, position: i })) });
    try {
      const r = await api<{ piece: PieceWithSections }>(`/api/pieces/${piece.id}/sections/order`, { body: { ids } });
      setPiece(r.piece);
    } catch {
      // Not saved: show the order as it is on the server.
      void loaded.reload();
    }
  }

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-5 px-4 pb-8 safe-bottom">
      <TopBar back="/pieces" title={piece.title}>
        <button onClick={() => setEditing(true)} aria-label="עריכה" className="flex h-11 w-11 items-center justify-center rounded-full text-xl active:bg-accent-soft">
          ✏️
        </button>
      </TopBar>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-muted">
          {piece.composer && <span>{piece.composer}</span>}
          {piece.status !== "learning" && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-sm text-accent">{PIECE_LABEL[piece.status]}</span>}
        </div>
        <StatusBar counts={counts} total={piece.sections.length} />
        {piece.sections.length > 0 && (
          <div className="flex flex-wrap gap-x-3 text-sm text-muted">
            {SECTION_STATUSES.filter((s) => counts[s]).map((s) => (
              <span key={s}>
                {SECTION_LABEL[s].replace(" ✓", "")}: {counts[s]}
              </span>
            ))}
          </div>
        )}
        {piece.notes && <p className="whitespace-pre-line rounded-2xl bg-card p-3 text-[15px] ring-1 ring-line">{piece.notes}</p>}
      </section>

      <PieceScores pieceId={piece.id} />

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">קטעים</h2>
          {piece.sections.length > 1 && (
            <button className="rounded-xl px-3 py-1.5 text-sm text-accent active:bg-accent-soft" onClick={() => setOrdering((v) => !v)}>
              {ordering ? "סיום" : "↕️ סידור"}
            </button>
          )}
        </div>

        {piece.sections.length === 0 && (
          <button onClick={() => setAdding(true)} className="w-full rounded-2xl border-2 border-dashed border-line p-6 text-center text-muted">
            <div className="font-medium">עוד אין קטעים</div>
            <div className="text-sm">חלוקה לקטעים קטנים עוזרת לדעת מה לתרגל</div>
          </button>
        )}

        <ul className="space-y-2">
          {piece.sections.map((s, i) => {
            const lp = press(s);
            return (
            <li key={s.id} className="flex items-center gap-2">
              <button
                {...lp.props}
                data-press
                onClick={() => !lp.wasLong() && !ordering && setOpenSection(s.id)}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl bg-card px-4 py-3.5 text-start ring-1 ring-line active:bg-accent-soft"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{s.name}</div>
                  {(s.target_bpm || s.current_bpm || s.notes) && (
                    <div className="truncate text-sm text-muted">
                      {[s.current_bpm && s.target_bpm ? `🥁 ${s.current_bpm}/${s.target_bpm} BPM` : s.target_bpm ? `🎯 ${s.target_bpm} BPM` : s.current_bpm ? `🥁 ${s.current_bpm} BPM` : "", s.notes ?? ""].filter(Boolean).join(" · ")}
                    </div>
                  )}
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-sm ${SECTION_STYLE[s.status]}`}>{SECTION_LABEL[s.status]}</span>
              </button>
              {ordering && (
                <div className="flex shrink-0 flex-col">
                  <button aria-label="למעלה" disabled={i === 0} onClick={() => void move(i, -1)} className="h-8 w-10 rounded-lg text-lg disabled:opacity-25 active:bg-accent-soft">
                    ▲
                  </button>
                  <button
                    aria-label="למטה"
                    disabled={i === piece.sections.length - 1}
                    onClick={() => void move(i, 1)}
                    className="h-8 w-10 rounded-lg text-lg disabled:opacity-25 active:bg-accent-soft"
                  >
                    ▼
                  </button>
                </div>
              )}
            </li>
            );
          })}
        </ul>
        {piece.sections.length > 0 && !ordering && <p className="text-center text-xs text-muted">לחיצה ארוכה על קטע: מצב, תרגול, סידור ומחיקה</p>}

        {!ordering && (
          <button className={btn.ghost + " w-full"} onClick={() => setAdding(true)}>
            ➕ הוספת קטעים
          </button>
        )}
      </section>

      {menu && (
        <ActionSheet
          title={menu.name}
          subtitle={piece.title}
          onClose={() => setMenu(null)}
          actions={[
            { icon: "⏱️", label: "לתרגל את הקטע (טיימר + מטרונום)", onSelect: () => router.push(`/practice?section=${menu.id}`) },
            { icon: "📝", label: "עריכה: טמפו, שם והערות", onSelect: () => setOpenSection(menu.id) },
            piece.sections[0]?.id !== menu.id && { icon: "⬆️", label: "להזיז למעלה", onSelect: () => move(piece.sections.findIndex((x) => x.id === menu.id), -1) },
            piece.sections[piece.sections.length - 1]?.id !== menu.id && { icon: "⬇️", label: "להזיז למטה", onSelect: () => move(piece.sections.findIndex((x) => x.id === menu.id), 1) },
            {
              icon: "🗑",
              label: "מחיקה",
              danger: `למחוק את "${menu.name}"?`,
              onSelect: async () => {
                const r = await api<{ piece: PieceWithSections }>(`/api/sections/${menu.id}`, { method: "DELETE" });
                setPiece(r.piece);
              },
            },
          ]}
          rename={{
            fields: [{ key: "name", label: "שם הקטע", value: menu.name, required: true }],
            onSave: async (v) => {
              const r = await api<{ piece: PieceWithSections }>(`/api/sections/${menu.id}`, { method: "PATCH", body: { name: v.name } });
              setPiece(r.piece);
            },
          }}
        >
          <div className="grid grid-cols-4 gap-1.5 pb-1">
            {SECTION_STATUSES.map((st) => (
              <button
                key={st}
                onClick={async () => {
                  setMenu({ ...menu, status: st });
                  const r = await api<{ piece: PieceWithSections }>(`/api/sections/${menu.id}`, { method: "PATCH", body: { status: st } });
                  setPiece(r.piece);
                }}
                className={`rounded-xl py-2.5 text-[14px] font-medium ${SECTION_STYLE[st]} ${menu.status === st ? "ring-2 ring-accent" : "opacity-70"}`}
              >
                {SECTION_LABEL[st]}
              </button>
            ))}
          </div>
        </ActionSheet>
      )}
      {section && <SectionSheet key={section.id} section={section} onChange={setPiece} onClose={() => setOpenSection(null)} />}
      {editing && <PieceSheet piece={piece} onChange={setPiece} onDeleted={() => router.replace("/pieces")} onClose={() => setEditing(false)} />}
      {adding && <AddSectionsSheet piece={piece} onChange={setPiece} onClose={() => setAdding(false)} />}
    </main>
  );
}
