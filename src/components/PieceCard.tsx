"use client";

// A piece in the list: title, composer, and a bar showing its sections by status.

import Link from "next/link";
import { Zoom } from "@/components/Zoom";
import { SECTION_STATUSES, type PieceSummary, type SectionStatus } from "@/lib/practice";

const BAR: Record<SectionStatus, string> = {
  new: "bg-gray-200",
  learning: "bg-amber-300",
  almost: "bg-sky-400",
  solid: "bg-green-500",
};

export function StatusBar({ counts, total }: { counts: Record<SectionStatus, number>; total: number }) {
  if (!total) return <div className="h-2 rounded-full bg-gray-100" />;
  return (
    <div className="flex h-2 overflow-hidden rounded-full bg-gray-100">
      {[...SECTION_STATUSES].reverse().map((s) =>
        counts[s] ? <div key={s} className={BAR[s]} style={{ width: `${(counts[s] / total) * 100}%` }} /> : null,
      )}
    </div>
  );
}

export function PieceCard({ piece, extra }: { piece: PieceSummary; extra?: Omit<React.ComponentProps<"a">, "href" | "className"> }) {
  return (
    <Zoom href={`/p/${piece.id}`}>
    <Link href={`/p/${piece.id}`} transitionTypes={["nav-zoom"]} {...extra} data-press className="block space-y-2 rounded-2xl bg-card p-4 ring-1 ring-line active:bg-accent-soft">
      <div className="flex items-baseline justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-lg font-semibold">{piece.title}</div>
          {piece.composer && <div className="truncate text-sm text-muted">{piece.composer}</div>}
        </div>
        <div className="shrink-0 text-sm text-muted">
          {piece.total ? `${piece.solid}/${piece.total} קטעים ✓` : "בלי קטעים"}
        </div>
      </div>
      <StatusBar counts={piece.counts} total={piece.total} />
    </Link>
    </Zoom>
  );
}
