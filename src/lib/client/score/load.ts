"use client";
// Open a score file in the browser: MIDI -> notes only; MusicXML / MXL / MEI / Humdrum / ABC -> Verovio
// (sheet music + notes). Also lays the sheet out for the screen width.

import { Midi } from "@tonejs/midi";
import { fromMidi, fromTimemap, type ScoreFormat, type ScoreModel, type TimemapEntry } from "@/lib/score/model";
import { createToolkit, type VerovioToolkit } from "./verovio";

export interface LoadedScore {
  model: ScoreModel;
  /** Present when the score has sheet music. */
  toolkit: VerovioToolkit | null;
  title?: string;
  composer?: string;
}

export async function loadScore(format: ScoreFormat, data: ArrayBuffer): Promise<LoadedScore> {
  if (format === "midi") {
    const midi = new Midi(data);
    return { model: fromMidi(midi), toolkit: null, title: midi.name || undefined };
  }

  const tk = await createToolkit(format === "krn");
  tk.setOptions({ breaks: "auto", footer: "none", header: "encoded", adjustPageHeight: true, scale: 40, pageWidth: 1000 });
  const ok = format === "mxl" ? tk.loadZipDataBuffer(data) : tk.loadData(new TextDecoder().decode(data));
  if (!ok) throw new Error("לא הצלחתי לקרוא את קובץ התווים");

  // Staff and bar number of every element, from the score's MEI.
  const mei = new DOMParser().parseFromString(tk.getMEI({}), "application/xml");
  const staffOfId = new Map<string, number>();
  const barOfId = new Map<string, number>();
  for (const staff of Array.from(mei.getElementsByTagName("staff"))) {
    const n = Number(staff.getAttribute("n")) || 1;
    for (const note of Array.from(staff.getElementsByTagName("note"))) {
      const id = note.getAttribute("xml:id");
      if (id) staffOfId.set(id, n);
    }
  }
  let index = 0;
  for (const m of Array.from(mei.getElementsByTagName("measure"))) {
    index++;
    const id = m.getAttribute("xml:id");
    const n = parseInt(m.getAttribute("n") ?? "", 10);
    if (id) barOfId.set(id, Number.isFinite(n) ? n : index);
  }

  const timemap = tk.renderToTimemap({ includeMeasures: true }) as TimemapEntry[];
  const model = fromTimemap(
    timemap,
    (id) => {
      try {
        const v = tk.getMIDIValuesForElement(id);
        return v && v.pitch > 0 ? v.pitch : null;
      } catch {
        return null;
      }
    },
    (id) => staffOfId.get(id) ?? 1,
    (id, i) => barOfId.get(id) ?? i + 1,
  );

  const meta = (() => {
    const head = mei.getElementsByTagName("meiHead")[0];
    const title = head?.getElementsByTagName("title")[0]?.textContent?.trim();
    const composer = head?.querySelector("composer, persName[role='composer']")?.textContent?.trim();
    return { title: title || undefined, composer: composer || undefined };
  })();
  return { model, toolkit: tk, ...meta };
}

/** Lay the sheet out for a width in CSS pixels; returns one SVG string per page. */
export function renderPages(tk: VerovioToolkit, widthPx: number, zoom: number): string[] {
  const scale = Math.round(32 * zoom);
  tk.setOptions({
    scale,
    pageWidth: Math.max(400, Math.round((widthPx * 100) / scale)),
    pageMarginLeft: 30,
    pageMarginRight: 30,
    pageMarginTop: 30,
    pageMarginBottom: 30,
    adjustPageHeight: true,
    breaks: "auto",
    footer: "none",
    header: "encoded",
    svgViewBox: true,
    svgRemoveXlink: true,
  });
  tk.redoLayout({});
  const pages: string[] = [];
  for (let p = 1; p <= tk.getPageCount(); p++) pages.push(tk.renderToSVG(p));
  return pages;
}
