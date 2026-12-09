"use client";

// Settings: page transitions on/off, and how see-through the buttons are.

import { useEffect, useState } from "react";
import { btn } from "@/components/ui";
import { getLook, MAX_GLASS, setLook, type Look } from "@/lib/client/look";

export function LookSettings() {
  const [look, setState] = useState<Look | null>(null);
  useEffect(() => {
    // Kept on the phone: read after the first draw.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(getLook());
  }, []);
  if (!look) return null;
  const change = (l: Look) => {
    setState(l);
    setLook(l);
  };
  return (
    <section className="space-y-4 rounded-2xl bg-card p-4 ring-1 ring-line">
      <h2 className="text-lg font-bold">✨ תחושה</h2>
      <label className="flex items-center justify-between gap-3">
        <span>
          <span className="block font-medium">אנימציות מעבר בין מסכים</span>
          <span className="block text-sm text-muted">החלקה עדינה כשעוברים מסך</span>
        </span>
        <input type="checkbox" className="h-6 w-6 accent-[var(--accent)]" checked={look.motion} onChange={(e) => change({ ...look, motion: e.target.checked })} />
      </label>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-medium">שקיפות כפתורים</span>
          <span className="text-sm text-muted">{look.glass === 0 ? "בלי" : `${look.glass}%`}</span>
        </div>
        <input type="range" min={0} max={MAX_GLASS} step={5} value={look.glass} onChange={(e) => change({ ...look, glass: Number(e.target.value) })} className="w-full accent-[var(--accent)]" dir="ltr" />
        <div className="flex gap-2">
          <span className={btn.primary + " flex-1 text-[15px]"}>כפתור</span>
          <span className={btn.soft + " flex-1 text-[15px]"}>כפתור רך</span>
        </div>
      </div>
    </section>
  );
}
