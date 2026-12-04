"use client";
// Long press on a list item (touch or mouse) opens its menu, like a phone app. A short tap still does the normal thing.

import { useRef } from "react";

export function useLongPress<T>(onLong: (item: T) => void, ms = 480) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  return (item: T) => ({
    props: {
      onPointerDown: (e: React.PointerEvent) => {
        fired.current = false;
        start.current = { x: e.clientX, y: e.clientY };
        cancel();
        timer.current = setTimeout(() => {
          fired.current = true;
          navigator.vibrate?.(15);
          onLong(item);
        }, ms);
      },
      onPointerMove: (e: React.PointerEvent) => {
        const s = start.current;
        if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 10) cancel();
      },
      onPointerUp: cancel,
      onPointerLeave: cancel,
      onPointerCancel: cancel,
      // Android's own long press (and right click on a computer).
      onContextMenu: (e: React.MouseEvent) => {
        e.preventDefault();
        if (!fired.current) {
          cancel();
          fired.current = true;
          onLong(item);
        }
      },
    },
    /** Call at the start of onClick: true when this click ended a long press. */
    wasLong: () => {
      const f = fired.current;
      fired.current = false;
      return f;
    },
  });
}
