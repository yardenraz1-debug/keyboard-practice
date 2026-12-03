"use client";
// Upload a score file (raw bytes) to /api/scores.

import { ApiError } from "../api";
import type { ScoreFormat } from "@/lib/score/model";

export interface ScoreInfo {
  id: string;
  piece_id: string | null;
  title: string;
  composer: string | null;
  format: ScoreFormat;
  bytes: number | null;
  source: string;
  source_url: string | null;
  created_at: string;
}

export async function uploadScore(file: File, pieceId?: string, source?: "scan"): Promise<ScoreInfo> {
  if (file.size > 4 * 1024 * 1024) throw new ApiError("הקובץ גדול מדי (עד 4 MB)", 413);
  let res: Response;
  try {
    res = await fetch("/api/scores", {
      method: "POST",
      headers: {
        "Content-Type": "application/octet-stream",
        "X-File-Name": encodeURIComponent(file.name),
        ...(pieceId ? { "X-Piece-Id": pieceId } : {}),
        ...(source ? { "X-Score-Source": source } : {}),
      },
      body: file,
    });
  } catch {
    throw new ApiError("אין חיבור לאינטרנט", 0, "offline");
  }
  const data = (await res.json().catch(() => ({}))) as { score?: ScoreInfo; error?: string };
  if (!res.ok || !data.score) throw new ApiError(data.error || "שגיאה", res.status);
  return data.score;
}

export const FORMAT_LABEL: Record<ScoreFormat, string> = {
  musicxml: "MusicXML",
  mxl: "MusicXML",
  mei: "MEI",
  krn: "Humdrum",
  abc: "ABC",
  midi: "MIDI",
};
