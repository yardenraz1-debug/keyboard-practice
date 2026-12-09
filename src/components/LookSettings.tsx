"use client";

// Settings: page transitions on/off, and the surface style (solid / see-through buttons / liquid glass)
// with how see-through it is.

import { useEffect, useState } from "react";
import { btn } from "@/components/ui";
import { getLook, MAX_GLASS, setLook, type Look, type LookStyle } from "@/lib/client/look";

const STYLES: [LookStyle, string, string][] = [
  ["solid", "רגיל", "צבעים מלאים"],
  ["clear", "שקוף", "כפתורים שקופים"],
  ["liquid", "זכוכית נוזלית", "כמו באייפון"],
];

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
          <span className="block text-sm text-muted">החלקה כשעוברים מסך</span>
        </span>
        <input type="checkbox" className="h-6 w-6 accent-[var(--accent)]" checked={look.motion} onChange={(e) => change({ ...look, motion: e.target.checked })} />
      </label>
      <div className="space-y-2">
        <div className="font-medium">סגנון</div>
        <div className="grid grid-cols-3 gap-2">
          {STYLES.map(([id, name, about]) => (
            <button
              key={id}
              onClick={() => change({ ...look, style: id, glass: id === "solid" ? look.glass : look.glass || (id === "liquid" ? 45 : 25) })}
              className={`rounded-2xl p-2.5 text-start ring-1 transition ${look.style === id ? "bg-accent-soft ring-accent" : "ring-line"}`}
            >
              <div className="text-[15px] font-semibold">{name}</div>
              <div className="text-xs text-muted">{about}</div>
            </button>
          ))}
        </div>
      </div>
      {look.style !== "solid" && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-medium">כמה שקוף</span>
            <span className="text-sm text-muted">{look.glass}%</span>
          </div>
          <input type="range" min={5} max={MAX_GLASS} step={5} value={Math.max(5, look.glass)} onChange={(e) => change({ ...look, glass: Number(e.target.value) })} className="w-full accent-[var(--accent)]" dir="ltr" />
        </div>
      )}
      <div className="flex gap-2">
        <span className={btn.primary + " flex-1 text-[15px]"}>כפתור</span>
        <span className={btn.soft + " flex-1 text-[15px]"}>כפתור רך</span>
      </div>
    </section>
  );
}
