"use client";

// "What's new": shown once on each phone after an update with new things in it (NEWS_ID goes up), then
// not again. Not on the login screen.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { btn } from "@/components/ui";
import { api, type Me } from "@/lib/client/api";

const NEWS_ID = 1;
const KEY = "kp:news-seen";

interface Item {
  icon: string;
  title: string;
  text: string;
  href: string;
  only?: (me: Me) => boolean;
}

const ITEMS: Item[] = [
  { icon: "🧠", title: "תרגולים יומיים", text: "ארבעה תרגולים קצרים כל יום: 10 אקורדים לנגן, זיהוי אקורדים בשמיעה, קריאה במפתח פה, וסולמות ומודוסים.", href: "/practice" },
  { icon: "🔔", title: "תזכורת יומית", text: "התראה בשעה שבוחרים, ועוד אחת בערב אם היעד היומי עוד לא הושג. מפעילים במסך התרגול.", href: "/practice" },
  { icon: "🎧", title: "תווים משיר", text: "מעלים שיר, והאפליקציה כותבת את חלק הפסנתר שבו כדף תווים לשתי ידיים.", href: "/audio", only: (me) => !!me.audio },
  { icon: "✨", title: "מראה חדש", text: "מעברים בין מסכים, ובהגדרות אפשר לבחור סגנון 'זכוכית נוזלית' כמו באייפון.", href: "/settings" },
  { icon: "⚡", title: "יותר מהירה", text: "המסכים נטענים מהר יותר.", href: "" },
];

export function WhatsNew() {
  const path = usePathname();
  const [items, setItems] = useState<Item[] | null>(null);

  useEffect(() => {
    if (path.startsWith("/login")) return;
    let seen = 0;
    try {
      seen = Number(localStorage.getItem(KEY)) || 0;
    } catch {
      return;
    }
    if (seen >= NEWS_ID) return;
    api<Me>("/api/me")
      .then((me) => {
        if (me.user) setItems(ITEMS.filter((i) => !i.only || i.only(me)));
      })
      .catch(() => undefined);
  }, [path]);

  if (!items) return null;
  const close = () => {
    try {
      localStorage.setItem(KEY, String(NEWS_ID));
    } catch {
      /* private mode */
    }
    setItems(null);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 sm:items-center" onClick={close}>
      <div className="max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-background p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] shadow-2xl sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 text-center">
          <div className="text-4xl">🎁</div>
          <h2 className="font-display text-2xl font-bold">מה חדש באפליקציה</h2>
        </div>
        <div className="space-y-2">
          {items.map((i) => (
            <div key={i.title} className="flex gap-3 rounded-2xl bg-card p-3 ring-1 ring-line">
              <span className="text-2xl leading-none">{i.icon}</span>
              <div className="min-w-0 flex-1">
                <div className="font-bold">{i.title}</div>
                <div className="text-[15px] text-muted">{i.text}</div>
                {i.href && (
                  <Link href={i.href} onClick={close} className="mt-1 inline-block text-sm font-medium text-accent">
                    לנסות ←
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
        <button className={btn.primary + " mt-4 w-full"} onClick={close}>
          מעולה!
        </button>
      </div>
    </div>
  );
}
