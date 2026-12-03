"use client";

// Add sections to a piece: one by name, several by bars, or a list of names.

import { useMemo, useState } from "react";
import { Sheet } from "./Sheet";
import { btn, field, Tabs } from "./ui";
import { api, ApiError } from "@/lib/client/api";
import { barSections, linesToNames, type PieceWithSections } from "@/lib/practice";

type Mode = "one" | "bars" | "names";

export function AddSectionsSheet({ piece, onChange, onClose }: { piece: PieceWithSections; onChange: (p: PieceWithSections) => void; onClose: () => void }) {
  const [mode, setMode] = useState<Mode>(piece.sections.length ? "one" : "bars");
  const [one, setOne] = useState("");
  const [bars, setBars] = useState("");
  const [per, setPer] = useState("8");
  const [names, setNames] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const list = useMemo(() => {
    if (mode === "one") return one.trim() ? [one.trim()] : [];
    if (mode === "bars") return barSections(Number(bars), Number(per));
    return linesToNames(names);
  }, [mode, one, bars, per, names]);

  async function add() {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ piece: PieceWithSections }>(`/api/pieces/${piece.id}/sections`, { body: { names: list } });
      onChange(r.piece);
      onClose();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "שגיאה");
      setBusy(false);
    }
  }

  return (
    <Sheet title="הוספת קטעים" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (list.length) void add();
        }}
      >
        <Tabs<Mode>
          value={mode}
          onChange={setMode}
          items={[
            ["one", "קטע אחד"],
            ["bars", "לפי תיבות"],
            ["names", "רשימה"],
          ]}
        />
        {mode === "one" && <input className={field} placeholder="שם הקטע (למשל: תיבות 17-24, פזמון)" value={one} onChange={(e) => setOne(e.target.value)} autoFocus />}
        {mode === "bars" && (
          <div className="flex items-center gap-2 text-[16px]">
            <input className={field + " w-24 text-center"} inputMode="numeric" placeholder="32" value={bars} onChange={(e) => setBars(e.target.value.replace(/\D/g, ""))} />
            <span className="shrink-0">תיבות, כל</span>
            <input className={field + " w-20 text-center"} inputMode="numeric" value={per} onChange={(e) => setPer(e.target.value.replace(/\D/g, ""))} />
            <span className="shrink-0">לקטע</span>
          </div>
        )}
        {mode === "names" && <textarea className={field + " min-h-32"} placeholder={"קטע בכל שורה"} value={names} onChange={(e) => setNames(e.target.value)} />}
        {mode !== "one" && list.length > 0 && <p className="text-sm text-muted">{list.slice(0, 6).join(" · ")}{list.length > 6 ? " ..." : ""}</p>}
        {error && <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>}
        <button className={btn.primary + " w-full"} disabled={busy || !list.length}>
          {busy ? "מוסיף..." : list.length > 1 ? `הוספת ${list.length} קטעים` : "הוספה"}
        </button>
      </form>
    </Sheet>
  );
}
