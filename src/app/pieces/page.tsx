"use client";

// Tab "היצירות שלי": her pieces, the score library, and adding sheet music.

import Link from "next/link";
import { PiecesList } from "@/components/home/PiecesList";
import { TopBar } from "@/components/ui";

export default function PiecesPage() {
  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pb-6 land:max-w-2xl">
      <TopBar title="🎼 היצירות שלי">
        <Link href="/pieces/new" className="flex h-11 items-center gap-1 rounded-full bg-accent-soft px-3.5 text-[15px] font-medium active:opacity-80">
          ➕ יצירה חדשה
        </Link>
      </TopBar>
      <PiecesList />
    </main>
  );
}
