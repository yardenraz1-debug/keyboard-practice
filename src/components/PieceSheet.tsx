"use client";

// Edit a piece: name, composer, notes, where it belongs (learning / repertoire / archive), delete.

import { useState } from "react";
import { ConfirmButton } from "./ConfirmButton";
import { Sheet } from "./Sheet";
import { btn, field } from "./ui";
import { api, ApiError } from "@/lib/client/api";
import { PIECE_LABEL, PIECE_STATUSES, type PieceStatus, type PieceWithSections } from "@/lib/practice";

export function PieceSheet({
  piece,
  onChange,
  onDeleted,
  onClose,
}: {
  piece: PieceWithSections;
  onChange: (p: PieceWithSections) => void;
  onDeleted: () => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(piece.title);
  const [composer, setComposer] = useState(piece.composer ?? "");
  const [notes, setNotes] = useState(piece.notes ?? "");
  const [status, setStatus] = useState<PieceStatus>(piece.status);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "שגיאה");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title="עריכת היצירה" onClose={onClose}>
      <div className="space-y-4">
        <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="שם היצירה" />
        <input className={field} value={composer} onChange={(e) => setComposer(e.target.value)} placeholder="מלחין/ה או אמן/ית" />
        <textarea className={field + " min-h-24"} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="הערות על היצירה" />

        <div className="space-y-2">
          <div className="font-semibold">איפה היא נמצאת?</div>
          <div className="grid grid-cols-3 gap-2">
            {PIECE_STATUSES.map((s) => (
              <button
                key={s}
                onClick={() => setStatus(s)}
                className={`rounded-2xl py-3 text-[15px] font-medium ${status === s ? "bg-accent text-on-accent" : "bg-accent-soft"}`}
              >
                {PIECE_LABEL[s]}
              </button>
            ))}
          </div>
          <p className="text-sm text-muted">ברפרטואר: יצירה שכבר למדת וכדאי לחזור אליה מדי פעם.</p>
        </div>

        {error && <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>}

        <button
          className={btn.primary + " w-full"}
          disabled={busy || !title.trim()}
          onClick={() =>
            void run(async () => {
              const r = await api<{ piece: PieceWithSections }>(`/api/pieces/${piece.id}`, { method: "PATCH", body: { title, composer, notes, status } });
              onChange(r.piece);
              onClose();
            })
          }
        >
          שמירה
        </button>

        <ConfirmButton
          label="מחיקת היצירה"
          confirm="כן, למחוק עם כל הקטעים"
          disabled={busy}
          onConfirm={() =>
            void run(async () => {
              await api(`/api/pieces/${piece.id}`, { method: "DELETE" });
              onDeleted();
            })
          }
        />
      </div>
    </Sheet>
  );
}
