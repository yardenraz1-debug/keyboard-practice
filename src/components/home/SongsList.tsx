"use client";

// "השירים שלי": her songs (chords over lyrics), long press for a menu (open, practice, rename, delete).

import Link from "next/link";
import { Zoom } from "@/components/Zoom";
import { useRouter } from "next/navigation";
import { type SetStateAction, useState } from "react";
import { ActionSheet } from "@/components/ActionSheet";
import { field, Loading } from "@/components/ui";
import { api } from "@/lib/client/api";
import { useLongPress } from "@/lib/client/longPress";
import { useApi } from "@/lib/client/useApi";

interface SongItem {
  id: string;
  title: string;
  artist: string | null;
  chords: string[];
}

export function SongsList() {
  const router = useRouter();
  // Kept while the app is open (useApi.ts): the tab opens with the list in it.
  const list = useApi<{ songs: SongItem[] }>("/api/songs");
  const songs = list.data?.songs ?? (list.error ? [] : null);
  const setSongs = (v: SetStateAction<SongItem[] | null>) =>
    list.mutate((cur) => ({ songs: (typeof v === "function" ? v(cur?.songs ?? null) : v) ?? [] }));
  const [q, setQ] = useState("");
  const [menu, setMenu] = useState<SongItem | null>(null);
  const press = useLongPress<SongItem>((s) => setMenu(s));
  return (
    <section className="space-y-3">
      {songs?.length === 0 && (
        <Link href="/songs/new" className="block rounded-2xl border-2 border-dashed border-line p-5 text-center text-muted">
          <div className="text-3xl">🎤</div>
          <div className="mt-1 font-medium">שירים עם אקורדים</div>
          <div className="text-sm">מ-Tab4u, Ultimate Guitar או כל אתר אקורדים, בעברית ובאנגלית</div>
        </Link>
      )}
      {!songs && <Loading />}
      {songs && songs.length > 6 && <input className={field} placeholder="חיפוש שיר או אמן" value={q} onChange={(e) => setQ(e.target.value)} dir="auto" />}
      {songs
        ?.filter((s) => !q.trim() || `${s.title} ${s.artist ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()))
        .map((s) => {
        const lp = press(s);
        return (
        <Zoom key={s.id} href={`/song/${s.id}`}>
        <Link
          href={`/song/${s.id}`}
          transitionTypes={["nav-zoom"]}
          {...lp.props}
          onClick={(e) => lp.wasLong() && e.preventDefault()}
          data-press
          className="flex items-center gap-3 rounded-2xl bg-card p-4 ring-1 ring-line active:bg-accent-soft"
        >
          <span className="text-2xl">🎤</span>
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold">{s.title}</div>
            <div className="truncate text-sm text-muted">
              {s.artist ? `${s.artist} · ` : ""}
              <span dir="ltr">{s.chords.join(" ")}</span>
            </div>
          </div>
        </Link>
        </Zoom>
        );
      })}
      {songs && songs.length > 0 && <p className="text-center text-xs text-muted">לחיצה ארוכה על שיר: מחיקה, שינוי שם ועוד</p>}
      {menu && (
        <ActionSheet
          title={menu.title}
          subtitle={menu.artist}
          onClose={() => setMenu(null)}
          actions={[
            { icon: "📖", label: "פתיחה", onSelect: () => router.push(`/song/${menu.id}`) },
            { icon: "⏱️", label: "לתרגל את השיר", onSelect: () => router.push(`/practice?song=${menu.id}`) },
            {
              icon: "🗑",
              label: "מחיקה",
              danger: `למחוק את השיר "${menu.title}"?`,
              onSelect: async () => {
                await api(`/api/songs/${menu.id}`, { method: "DELETE" });
                setSongs((list) => list?.filter((x) => x.id !== menu.id) ?? null);
              },
            },
          ]}
          rename={{
            fields: [
              { key: "title", label: "שם השיר", value: menu.title, required: true },
              { key: "artist", label: "אמן", value: menu.artist ?? "" },
            ],
            onSave: async (v) => {
              await api(`/api/songs/${menu.id}`, { method: "PATCH", body: { title: v.title, artist: v.artist } });
              setSongs((list) => list?.map((x) => (x.id === menu.id ? { ...x, title: v.title.trim(), artist: v.artist.trim() || null } : x)) ?? null);
            },
          }}
        />
      )}
    </section>
  );
}
