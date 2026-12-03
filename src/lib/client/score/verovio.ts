"use client";
// Verovio (the notation engine) loaded on demand. The plain module reads MusicXML / MEI / ABC;
// Humdrum (.krn, KernScores) needs the larger "hum" module. Each is loaded once.

import { VerovioToolkit } from "verovio/esm";

type ModuleFactory = () => Promise<unknown>;
const modules = new Map<string, Promise<unknown>>();

function loadModule(hum: boolean): Promise<unknown> {
  const file = hum ? "verovio-module-hum.mjs" : "verovio-module.mjs";
  let p = modules.get(file);
  if (!p) {
    p = import(/* turbopackIgnore: true */ /* webpackIgnore: true */ `/verovio/${file}`).then((m: { default: ModuleFactory }) => m.default());
    p.catch(() => modules.delete(file));
    modules.set(file, p);
  }
  return p;
}

export async function createToolkit(hum: boolean): Promise<VerovioToolkit> {
  const mod = await loadModule(hum);
  return new VerovioToolkit(mod as ConstructorParameters<typeof VerovioToolkit>[0]);
}

export type { VerovioToolkit };
