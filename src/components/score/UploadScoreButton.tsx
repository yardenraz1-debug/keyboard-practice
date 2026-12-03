"use client";

// "Open a score file": picks a file from the phone and uploads it (to a piece, or as a new piece).
// No `accept` filter: iPhone greys out files with unfamiliar extensions (.mxl, .krn), so the server checks.

import { useRef, useState } from "react";
import { ApiError } from "@/lib/client/api";
import { uploadScore, type ScoreInfo } from "@/lib/client/score/upload";

export function UploadScoreButton({ pieceId, className, label, onDone }: { pieceId?: string; className: string; label: string; onDone: (s: ScoreInfo) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <button type="button" className={className} disabled={busy} onClick={() => input.current?.click()}>
        {busy ? "מעלה..." : label}
      </button>
      <input
        ref={input}
        type="file"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setBusy(true);
          setError(null);
          try {
            onDone(await uploadScore(file, pieceId));
          } catch (err) {
            setError(err instanceof ApiError ? err.message : "שגיאה בהעלאה");
          } finally {
            setBusy(false);
          }
        }}
      />
      {error && <p className="rounded-xl bg-red-50 p-3 text-center text-sm text-red-800">{error}</p>}
    </div>
  );
}
