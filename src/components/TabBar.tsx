"use client";

// Bottom tabs: כלים, השירים שלי, היצירות שלי. Shown on the main screens; a spacer keeps the content
// above it. Icons are grey on the tabs that aren't open, like the theory app.

import { markReturn } from "@/lib/client/scrollMemory";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { showsTabBar, TABS, tabOf } from "@/lib/client/tabs";

export function TabBar() {
  const path = usePathname();
  if (!showsTabBar(path)) return null;
  const active = tabOf(path);
  return (
    <>
      <div aria-hidden className="h-[calc(env(safe-area-inset-bottom)+4.5rem)] shrink-0" />
      <nav
        aria-label="ניווט ראשי"
        style={{ viewTransitionName: "tabbar" }}
        className="music-tabs fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 gap-1 bg-card/95 px-2 pt-1.5 pb-[calc(env(safe-area-inset-bottom)+0.375rem)] shadow-[0_-1px_0_var(--line)] backdrop-blur"
      >
        <div className="music-rail" aria-hidden="true">
          <span style={{transform: `translateX(-${Math.max(0,TABS.findIndex(t => t.id === active))*100}%)`}} />
        </div>
        {TABS.map((t) => {
          const on = t.id === active;
          return (
            <Link
              transitionTypes={["nav-tab"]}
              scroll={false}
              onClick={() => markReturn("tab")}
              key={t.id}
              href={t.href}
              aria-current={on ? "page" : undefined}
              className={`relative mx-auto flex min-h-[52px] w-full max-w-40 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-[13px] transition ${on ? "font-bold text-foreground" : "font-medium text-muted active:bg-accent-soft/60"}`}
            >
              <span className={`text-[22px] leading-none ${on ? "" : "opacity-80 grayscale-[60%]"}`}>{t.icon}</span>
              <span className="whitespace-nowrap">{t.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
