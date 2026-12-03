"use client";

// A delete button that asks once more on the spot (no browser pop-up).

import { useState } from "react";
import { btn } from "./ui";

export function ConfirmButton({ label, confirm, onConfirm, disabled }: { label: string; confirm: string; onConfirm: () => void; disabled?: boolean }) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button className={btn.danger + " w-full"} disabled={disabled} onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  return (
    <div className="flex gap-2">
      <button className="flex-1 rounded-2xl bg-red-600 px-4 py-3 font-semibold text-white disabled:opacity-50" disabled={disabled} onClick={onConfirm}>
        {confirm}
      </button>
      <button className={btn.ghost + " flex-1"} onClick={() => setAsking(false)}>
        ביטול
      </button>
    </div>
  );
}
