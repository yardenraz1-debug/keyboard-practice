"use client";

// All her recordings over the band, newest first. Tap one to listen, balance, line up, share or delete.

import Link from "next/link";
import { TakeList } from "@/components/jam/Takes";
import { btn, TopBar } from "@/components/ui";

export default function TakesPage() {
  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pb-8 safe-bottom land:max-w-2xl">
      <TopBar back="/jam" title="📼 ההקלטות שלי" />
      <TakeList
        showTune
        empty={
          <div className="space-y-3 py-6 text-center">
            <p className="text-muted">עוד אין הקלטות. בוחרים שיר, לוחצים ⏺ הקלטה ושרים עם הלהקה.</p>
            <Link href="/jam" className={btn.soft}>
              לשירים
            </Link>
          </div>
        }
      />
      <p className="text-center text-xs text-muted">כל הקלטה נשמרת בשני ערוצים (הלהקה והקול), כדי שאפשר יהיה לאזן ביניהם ולסנכרן אחר כך.</p>
    </main>
  );
}
