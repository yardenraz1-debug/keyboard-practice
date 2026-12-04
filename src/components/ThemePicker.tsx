"use client";

// Settings: pick the app's colour theme. Tapping a theme shows it right away.

import { useEffect, useState } from "react";
import { THEMES, getThemeChoice, setThemeChoice, type ThemeChoice } from "@/lib/client/theme";

export function ThemePicker() {
  const [choice, setChoice] = useState<ThemeChoice | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the saved choice once
    setChoice(getThemeChoice());
  }, []);

  const pick = (id: ThemeChoice) => {
    setChoice(id);
    setThemeChoice(id);
  };

  return (
    <section className="space-y-2">
      <h2 className="font-semibold">🎨 עיצוב</h2>
      <div className="grid grid-cols-2 gap-2 land:grid-cols-3">
        {THEMES.map((t) => {
          const [bg, card, accent, accent2] = t.swatch;
          const on = choice === t.id;
          return (
            <button
              key={t.id}
              onClick={() => pick(t.id)}
              aria-pressed={on}
              className={`overflow-hidden rounded-2xl bg-card text-start ring-1 transition active:scale-[0.98] ${on ? "ring-[3px] ring-accent" : "ring-line"}`}
            >
              {/* A tiny screen in the theme's colours. */}
              <div className="space-y-1.5 p-2.5" style={{ background: t.id === "auto" ? `linear-gradient(135deg, ${bg} 50%, ${card} 50%)` : bg }}>
                <div className="h-2 w-12 rounded-full" style={{ background: accent, opacity: 0.35 }} />
                <div className="rounded-lg py-2" style={{ background: accent }} />
                <div className="flex gap-1.5">
                  <div className="h-5 flex-1 rounded-md" style={{ background: t.id === "auto" ? "#211d2e" : card, boxShadow: "inset 0 0 0 1px rgb(0 0 0 / 0.06)" }} />
                  <div className="h-5 w-5 rounded-full" style={{ background: accent2 }} />
                </div>
              </div>
              <div className="px-2.5 py-2">
                <div className="flex items-center justify-between gap-1 font-semibold">
                  <span className="truncate">{t.he}</span>
                  {on && <span className="text-accent">✓</span>}
                </div>
                <div className="text-xs leading-snug text-muted">{t.about}</div>
              </div>
            </button>
          );
        })}
      </div>
      <p className="text-sm text-muted">נשמר בטלפון הזה. התווים עצמם נשארים על דף לבן בכל עיצוב.</p>
    </section>
  );
}
