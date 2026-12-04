"use client";

// Home: greeting, practice (today, streak, an idea), her pieces and songs, and the tools.

import Link from "next/link";
import { useEffect, useState } from "react";
import { ActionSheet } from "@/components/ActionSheet";
import { InstallCard } from "@/components/InstallCard";
import { PieceCard } from "@/components/PieceCard";
import { TodayCard } from "@/components/practice/TodayCard";
import { UploadScoreButton } from "@/components/score/UploadScoreButton";
import { useRouter } from "next/navigation";
import { btn, Loading, TopBar } from "@/components/ui";
import { api } from "@/lib/client/api";
import { useLongPress } from "@/lib/client/longPress";
import { useMe } from "@/lib/client/useMe";
import { PIECE_LABEL, type PieceStatus, type PieceSummary } from "@/lib/practice";

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return "לילה טוב";
  if (h < 12) return "בוקר טוב";
  if (h < 17) return "צהריים טובים";
  if (h < 21) return "ערב טוב";
  return "לילה טוב";
}


interface SongItem {
  id: string;
  title: string;
  artist: string | null;
  chords: string[];
}

function SongsList() {
  const router = useRouter();
  const [songs, setSongs] = useState<SongItem[] | null>(null);
  const [menu, setMenu] = useState<SongItem | null>(null);
  const press = useLongPress<SongItem>((s) => setMenu(s));
  useEffect(() => {
    api<{ songs: SongItem[] }>("/api/songs")
      .then((r) => setSongs(r.songs))
      .catch(() => setSongs([]));
  }, []);
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">השירים שלי</h2>
        <Link href="/songs/new" className={btn.soft + " py-2"}>
          ➕ שיר חדש
        </Link>
      </div>
      {songs?.length === 0 && (
        <Link href="/songs/new" className="block rounded-2xl border-2 border-dashed border-line p-5 text-center text-muted">
          <div className="text-3xl">🎤</div>
          <div className="mt-1 font-medium">שירים עם אקורדים</div>
          <div className="text-sm">מ-Tab4u, Ultimate Guitar או כל אתר אקורדים, בעברית ובאנגלית</div>
        </Link>
      )}
      {songs?.map((s) => {
        const lp = press(s);
        return (
        <Link
          key={s.id}
          href={`/song/${s.id}`}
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
        );
      })}
      {songs && songs.length > 0 && <p className="text-center text-xs text-muted">לחיצה ארוכה על שיר או יצירה: מחיקה, שינוי שם ועוד</p>}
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

function PiecesList() {
  const router = useRouter();
  const [pieces, setPieces] = useState<PieceSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [menu, setMenu] = useState<PieceSummary | null>(null);
  const press = useLongPress<PieceSummary>((p) => setMenu(p));
  const patchPiece = async (id: string, body: Record<string, unknown>) => {
    await api(`/api/pieces/${id}`, { method: "PATCH", body });
    const r = await api<{ pieces: PieceSummary[] }>("/api/pieces");
    setPieces(r.pieces);
  };
  useEffect(() => {
    api<{ pieces: PieceSummary[] }>("/api/pieces")
      .then((r) => setPieces(r.pieces))
      .catch((e) => setError((e as Error).message));
  }, []);

  if (error) return <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>;
  if (!pieces) return <Loading />;

  const groups: PieceStatus[] = showArchived ? ["learning", "repertoire", "archived"] : ["learning", "repertoire"];
  const archived = pieces.filter((p) => p.status === "archived").length;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">היצירות שלי</h2>
        <Link href="/pieces/new" className={btn.soft + " py-2"}>
          ➕ יצירה חדשה
        </Link>
      </div>
      <Link href="/library" className="flex items-center gap-3 rounded-2xl bg-accent-soft px-4 py-4 active:opacity-80">
        <span className="text-3xl">🔎</span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">ספריית יצירות</div>
          <div className="text-sm text-muted">מוצרט, לאליזה, קאנון, שופן ועוד: נפתח ישר עם תווים חיים</div>
        </div>
        <span className="text-xl text-accent">←</span>
      </Link>
      <div className="grid grid-cols-2 gap-2">
        <Link href="/scan" className={btn.ghost + " text-[15px]"}>
          📷 צילום תווים
        </Link>
        <UploadScoreButton className={btn.ghost + " w-full text-[15px]"} label="📂 קובץ תווים" onDone={(s) => router.push(`/s/${s.id}`)} />
      </div>
      {pieces.length === 0 && (
        <Link href="/pieces/new" className="block rounded-2xl border-2 border-dashed border-line p-6 text-center text-muted">
          <div className="text-3xl">🎼</div>
          <div className="mt-1 font-medium">עוד אין יצירות</div>
          <div className="text-sm">אפשר להוסיף יצירה ולחלק אותה לקטעים</div>
        </Link>
      )}
      {groups.map((g) => {
        const list = pieces.filter((p) => p.status === g);
        if (!list.length) return null;
        return (
          <div key={g} className="space-y-2">
            {(g !== "learning" || groups.some((x) => x !== "learning" && pieces.some((p) => p.status === x))) && (
              <h3 className="pt-1 text-sm font-semibold text-muted">{PIECE_LABEL[g]}</h3>
            )}
            {list.map((p) => {
              const lp = press(p);
              return <PieceCard key={p.id} piece={p} extra={{ ...lp.props, onClick: (e) => lp.wasLong() && e.preventDefault() }} />;
            })}
          </div>
        );
      })}
      {archived > 0 && (
        <button className="w-full py-2 text-sm text-muted" onClick={() => setShowArchived((v) => !v)}>
          {showArchived ? "הסתרת הארכיון" : `בארכיון (${archived})`}
        </button>
      )}
      {menu && (
        <ActionSheet
          title={menu.title}
          subtitle={menu.composer}
          onClose={() => setMenu(null)}
          actions={[
            { icon: "📖", label: "פתיחה", onSelect: () => router.push(`/p/${menu.id}`) },
            { icon: "⏱️", label: "לתרגל את היצירה", onSelect: () => router.push(`/practice?piece=${menu.id}`) },
            menu.status !== "learning" && { icon: "📚", label: "להחזיר ללמידה", onSelect: () => patchPiece(menu.id, { status: "learning" }) },
            menu.status !== "repertoire" && { icon: "⭐", label: "לרפרטואר (למדתי, לשמור על זה)", onSelect: () => patchPiece(menu.id, { status: "repertoire" }) },
            menu.status !== "archived" && { icon: "📦", label: "לארכיון", onSelect: () => patchPiece(menu.id, { status: "archived" }) },
            {
              icon: "🗑",
              label: "מחיקה",
              danger: `למחוק את "${menu.title}" עם כל הקטעים שלה?`,
              onSelect: async () => {
                await api(`/api/pieces/${menu.id}`, { method: "DELETE" });
                setPieces((list) => list?.filter((x) => x.id !== menu.id) ?? null);
              },
            },
          ]}
          rename={{
            fields: [
              { key: "title", label: "שם היצירה", value: menu.title, required: true },
              { key: "composer", label: "מלחין", value: menu.composer ?? "" },
            ],
            onSave: (v) => patchPiece(menu.id, { title: v.title, composer: v.composer }),
          }}
        />
      )}
    </section>
  );
}

export default function Home() {
  const { me, error } = useMe();
  if (error) return <p className="m-5 rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>;
  if (!me?.user) return <Loading />;
  const firstName = me.user.full_name.split(" ")[0];

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-5 px-4 pb-8 safe-bottom">
      <TopBar title="יומן נגינה">
        <Link href="/settings" aria-label="הגדרות" className="flex h-11 w-11 items-center justify-center rounded-full text-2xl active:bg-accent-soft">
          ⚙️
        </Link>
      </TopBar>

      <section className="space-y-1">
        <h1 className="text-2xl font-bold">
          {greeting()}, {firstName} 🎹
        </h1>
      </section>

      <TodayCard />

      <PiecesList />

      <SongsList />

      <Link href="/jam" className="flex items-center gap-3 rounded-2xl bg-card p-4 ring-1 ring-line active:bg-accent-soft">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-3xl">🎤</div>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">אלתור ושירה</div>
          <div className="text-sm text-muted">להקת ג&apos;אז מנגנת סטנדרטים ובלוז, ואת שרה ומאלתרת מעליה, בסולם ובטמפו שלך</div>
        </div>
        <span className="text-2xl text-muted">‹</span>
      </Link>

      <section className="space-y-3">
        <h2 className="text-xl font-bold">כלים</h2>
        <div className="grid grid-cols-2 gap-2">
          <Link href="/tools/chords" className="rounded-2xl bg-card p-4 ring-1 ring-line active:bg-accent-soft">
            <div className="text-3xl">🎼</div>
            <div className="mt-1 font-semibold">אקורדים</div>
            <div className="text-sm text-muted">איזה אקורד אני מנגנת, ואיך מנגנים כל אקורד עם אצבוע</div>
          </Link>
          <Link href="/tools/progression" className="rounded-2xl bg-card p-4 ring-1 ring-line active:bg-accent-soft">
            <div className="text-3xl">🔀</div>
            <div className="mt-1 font-semibold">מהלך אקורדים</div>
            <div className="text-sm text-muted">מה לנגן אחרי, ב-7 סגנונות, ומהלכים מפורסמים</div>
          </Link>
          <Link href="/tools/circle" className="rounded-2xl bg-card p-4 ring-1 ring-line active:bg-accent-soft">
            <div className="text-3xl">🎡</div>
            <div className="mt-1 font-semibold">מעגל הקווינטות</div>
            <div className="text-sm text-muted">סימני מפתח, סולמות קרובים והאקורדים של כל סולם</div>
          </Link>
          <Link href="/tools/metronome" className="rounded-2xl bg-card p-4 ring-1 ring-line active:bg-accent-soft">
            <div className="text-3xl">🥁</div>
            <div className="mt-1 font-semibold">מטרונום</div>
            <div className="text-sm text-muted">טאפ, חלוקות והגברה הדרגתית עד הטמפו</div>
          </Link>
          <Link href="/tools/modes" className="col-span-2 flex items-center gap-3 rounded-2xl bg-card p-4 ring-1 ring-line active:bg-accent-soft">
            <div className="text-3xl">🎶</div>
            <div className="min-w-0">
              <div className="font-semibold">מודוסים וסולמות</div>
              <div className="text-sm text-muted">דורי, מיקסולידי, לידי ועוד: הצלילים, הצבע של כל אחד ולאיזה אקורד הוא מתאים</div>
            </div>
          </Link>
        </div>
      </section>

      <InstallCard compact />

    </main>
  );
}
