"use client";

// Bottom sheet. The phone's back button closes it.

import { useEffect, useRef, type ReactNode } from "react";

export function Sheet({ title, onClose, children, tall = false }: { title: ReactNode; onClose: () => void; children: ReactNode; tall?: boolean }) {
  // The phone's back button closes the sheet.
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  const idRef = useRef("");
  useEffect(() => {
    const id = Math.random().toString(36).slice(2);
    idRef.current = id;
    const depth = (history.state?.sheets ?? 0) + 1;
    history.pushState({ ...history.state, sheet: id, sheets: depth }, "");
    // Back closes only the top sheet (a sheet under it stays open).
    const onPop = () => {
      if ((history.state?.sheets ?? 0) < depth) closeRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const close = () => {
    if (history.state?.sheet === idRef.current) history.back();
    else onClose();
  };
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/40" onClick={close}>
      <div
        dir="rtl"
        className={`flex flex-col overflow-hidden rounded-t-3xl bg-background ${tall ? "h-[88%]" : "max-h-[88%]"}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-5 pb-2 pt-4">
          <h2 className="min-w-0 flex-1 truncate text-xl font-bold">{title}</h2>
          <button onClick={close} aria-label="סגירה" className="rounded-full bg-accent-soft px-3 py-1.5">
            ✕
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 pb-8">{children}</div>
      </div>
    </div>
  );
}

/** Close the top sheet from inside (e.g. after sending), going back like the ✕ button. */
export function closeSheet(onClose: () => void) {
  if (history.state?.sheet) history.back();
  else onClose();
}
