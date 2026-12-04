"use client";

// Which part of the keyboard to show, and whether keys show note names.

import { Sheet } from "../Sheet";
import { PRESET_LABEL, type NameStyle, type RangePreset } from "@/lib/score/keyboard";

const PRESETS: { value: RangePreset; hint: string }[] = [
  { value: "piece", hint: "כל התווים של היצירה" },
  { value: "follow", hint: "שתי אוקטבות שזזות עם המוזיקה" },
  { value: "right", hint: "רק התחום של יד ימין" },
  { value: "left", hint: "רק התחום של יד שמאל" },
  { value: "k61", hint: "כמו אורגנית רגילה (C2-C7)" },
  { value: "k49", hint: "C2-C6" },
  { value: "k88", hint: "פסנתר מלא" },
];

const NAMES: { value: NameStyle; label: string }[] = [
  { value: "off", label: "רק דו (C)" },
  { value: "solfege", label: "דו רה מי" },
  { value: "letters", label: "C D E" },
];

export function RangeSheet({
  current,
  names,
  onPick,
  onNames,
  onClose,
}: {
  current: RangePreset | "custom";
  names: NameStyle;
  onPick: (p: RangePreset) => void;
  onNames: (n: NameStyle) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="🎹 איזה חלק של המקלדת" onClose={onClose}>
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-2 land:grid-cols-4">
          {PRESETS.map((p) => (
            <button
              key={p.value}
              onClick={() => onPick(p.value)}
              className={`rounded-2xl p-3 text-start ${current === p.value ? "bg-accent text-on-accent" : "bg-accent-soft"}`}
            >
              <div className="font-semibold">{PRESET_LABEL[p.value]}</div>
              <div className={`text-xs ${current === p.value ? "opacity-85" : "text-muted"}`}>{p.hint}</div>
            </button>
          ))}
        </div>
        <p className="text-sm text-muted">אפשר גם ישירות על המקלדת: שתי אצבעות לזום, גרירה הצידה כדי לזוז, הקשה כפולה לכל היצירה.</p>
        <div className="space-y-2">
          <div className="font-semibold">שמות על הקלידים</div>
          <div className="flex gap-2">
            {NAMES.map((n) => (
              <button
                key={n.value}
                onClick={() => onNames(n.value)}
                className={`flex-1 rounded-2xl py-3 text-[15px] font-medium ${names === n.value ? "bg-accent text-on-accent" : "bg-accent-soft"}`}
              >
                {n.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
