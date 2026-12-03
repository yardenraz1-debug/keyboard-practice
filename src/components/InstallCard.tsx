"use client";

// "Add to home screen": a button on Android (Chrome's prompt), steps on iPhone (Safari's share menu).

import { btn, useInstall, useIsIos } from "./ui";

export function InstallCard({ compact = false }: { compact?: boolean }) {
  const { installed, canPrompt, install } = useInstall();
  const ios = useIsIos();
  if (installed) return compact ? null : <p className="text-muted">האפליקציה מותקנת במסך הבית ✓</p>;

  return (
    <div className="space-y-3 rounded-2xl bg-card p-4 ring-1 ring-line">
      <div className="font-semibold">📲 הוספה למסך הבית</div>
      {ios ? (
        <ol className="list-decimal space-y-1 ps-5 text-[15px] text-muted">
          <li>לפתוח את הדף ב-Safari</li>
          <li>
            ללחוץ על כפתור השיתוף <span aria-hidden>⬆️</span> בתחתית המסך
          </li>
          <li>לבחור &quot;הוספה למסך הבית&quot; ואז &quot;הוספה&quot;</li>
        </ol>
      ) : canPrompt ? (
        <button className={btn.primary + " w-full"} onClick={() => void install()}>
          התקנת האפליקציה
        </button>
      ) : (
        <p className="text-[15px] text-muted">בתפריט של Chrome (⋮) לבחור &quot;הוספה למסך הבית&quot; או &quot;התקנת אפליקציה&quot;.</p>
      )}
    </div>
  );
}
