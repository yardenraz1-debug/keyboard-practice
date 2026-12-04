"use client";

// Tab "השירים שלי": her songs with chords.

import Link from "next/link";
import { SongsList } from "@/components/home/SongsList";
import { TopBar } from "@/components/ui";

export default function SongsPage() {
  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pb-6 land:max-w-2xl">
      <TopBar title="🎤 השירים שלי">
        <Link href="/songs/new" className="flex h-11 items-center gap-1 rounded-full bg-accent-soft px-3.5 text-[15px] font-medium active:opacity-80">
          ➕ שיר חדש
        </Link>
      </TopBar>
      <SongsList />
    </main>
  );
}
