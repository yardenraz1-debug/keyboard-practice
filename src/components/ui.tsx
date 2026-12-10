"use client";

// Shared screen pieces: top bar, buttons, segmented tabs, install prompt.

import { markReturn } from "@/lib/client/scrollMemory";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

export const btn = {
  primary:
    "inline-flex items-center justify-center gap-2 rounded-2xl btn-fill-accent px-5 py-3.5 text-[17px] font-semibold text-on-accent shadow-sm active:scale-[0.98] transition disabled:opacity-50",
  soft: "inline-flex items-center justify-center gap-2 rounded-2xl btn-fill-soft px-4 py-3 text-[16px] font-medium active:scale-[0.98] transition disabled:opacity-50",
  ghost: "inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-[16px] font-medium ring-1 ring-line active:bg-accent-soft disabled:opacity-50",
  danger: "inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-[16px] font-medium text-red-700 ring-1 ring-red-200 active:bg-red-50 disabled:opacity-50",
};

export const field =
  "w-full rounded-2xl bg-card px-4 py-3.5 text-[17px] ring-1 ring-line placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-accent";

/** Top bar with an optional back link and actions on the other side. */
export function TopBar({ back, title, children }: { back?: string; title?: ReactNode; children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 -mx-4 flex min-h-14 items-center gap-2 bg-background/90 px-4 py-2 backdrop-blur">
      {back && (
        <Link href={back} transitionTypes={["nav-back"]} scroll={false} onClick={() => markReturn("back")} aria-label="חזרה" className="flex h-11 w-11 items-center justify-center rounded-full text-2xl active:bg-accent-soft">
          →
        </Link>
      )}
      <div className="font-display min-w-0 flex-1 truncate text-lg font-semibold">{title}</div>
      {children}
    </header>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: [T, string][] }) {
  return (
    <div className="flex rounded-2xl bg-accent-soft p-1 text-[15px]">
      {items.map(([v, label]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          className={`flex-1 rounded-xl py-2.5 font-medium transition ${value === v ? "bg-card shadow-sm" : "text-muted"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function Loading({ text = "טוען..." }: { text?: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-muted">
      <span className="h-8 w-8 animate-spin rounded-full border-4 border-accent-soft border-t-accent" />
      {text}
    </div>
  );
}

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** Chrome's "install app" prompt, when available. installed=true when already running as an app. */
export function useInstall() {
  const [evt, setEvt] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once on open
    setInstalled(window.matchMedia("(display-mode: standalone)").matches);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as InstallEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setEvt(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return {
    installed,
    canPrompt: !!evt,
    install: async () => {
      if (!evt) return;
      await evt.prompt();
      await evt.userChoice;
      setEvt(null);
    },
  };
}

/** Running on an iPhone/iPad (where "Add to Home Screen" is done from Safari's share menu). */
export function useIsIos() {
  const [ios, setIos] = useState(false);
  useEffect(() => {
    const ua = navigator.userAgent;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once on open
    setIos(/iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1));
  }, []);
  return ios;
}
