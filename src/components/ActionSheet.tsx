"use client";

// The menu a long press opens (like a phone app): a list of actions, with a second step to confirm
// deleting, and a small form for renaming.

import { useState, type ReactNode } from "react";
import { Sheet } from "./Sheet";
import { btn, field } from "./ui";
import { ApiError } from "@/lib/client/api";

export interface Action {
  icon: string;
  label: string;
  onSelect: () => void | Promise<void>;
  /** Red, and asks "are you sure?" first with this question. */
  danger?: string;
  /** Keep the menu open after it runs (e.g. a status change shown in place). */
  keepOpen?: boolean;
}

export interface RenameField {
  key: string;
  label: string;
  value: string;
  required?: boolean;
}

export function ActionSheet({
  title,
  subtitle,
  actions,
  onClose,
  children,
  rename,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions: (Action | false | null | undefined)[];
  onClose: () => void;
  /** Extra controls above the actions (status chips...). */
  children?: ReactNode;
  /** A "✏️ שינוי שם" action that opens a small form. */
  rename?: { fields: RenameField[]; onSave: (values: Record<string, string>) => Promise<void> };
}) {
  const [confirming, setConfirming] = useState<Action | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries((rename?.fields ?? []).map((f) => [f.key, f.value])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(a: Action | (() => Promise<void>), keepOpen = false) {
    setBusy(true);
    setError(null);
    try {
      await (typeof a === "function" ? a() : a.onSelect());
      if (!keepOpen) onClose();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "שגיאה");
    } finally {
      setBusy(false);
    }
  }

  const item = "flex w-full items-center gap-3 rounded-2xl bg-card px-4 py-3.5 text-start text-[17px] ring-1 ring-line active:bg-accent-soft disabled:opacity-50";
  const list = actions.filter((a): a is Action => !!a);

  return (
    <Sheet
      title={
        <span className="block min-w-0">
          <span className="block truncate">{title}</span>
          {subtitle && <span className="block truncate text-sm font-normal text-muted">{subtitle}</span>}
        </span>
      }
      onClose={onClose}
    >
      {confirming ? (
        <div className="space-y-3 pb-2">
          <p className="text-[17px]">{confirming.danger}</p>
          <p className="text-sm text-muted">אי אפשר לבטל את זה אחר כך.</p>
          {error && <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>}
          <div className="flex gap-2">
            <button className="flex-1 rounded-2xl bg-red-600 px-4 py-3.5 text-[17px] font-semibold text-white disabled:opacity-50" disabled={busy} onClick={() => void run(confirming)}>
              {busy ? "רגע..." : `כן, ${confirming.label}`}
            </button>
            <button className={btn.ghost + " flex-1"} onClick={() => setConfirming(null)}>
              ביטול
            </button>
          </div>
        </div>
      ) : renaming && rename ? (
        <form
          className="space-y-3 pb-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => rename.onSave(values));
          }}
        >
          {rename.fields.map((f) => (
            <label key={f.key} className="block space-y-1">
              <span className="text-sm font-semibold">{f.label}</span>
              <input className={field} value={values[f.key] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))} autoFocus={f === rename.fields[0]} />
            </label>
          ))}
          {error && <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>}
          <div className="flex gap-2">
            <button className={btn.primary + " flex-1"} disabled={busy || rename.fields.some((f) => f.required && !values[f.key]?.trim())} type="submit">
              שמירה
            </button>
            <button className={btn.ghost + " flex-1"} type="button" onClick={() => setRenaming(false)}>
              ביטול
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-2 pb-2">
          {children}
          {list
            .filter((a) => !a.danger)
            .map((a) => (
              <button key={a.label} disabled={busy} className={item} onClick={() => void run(a, a.keepOpen)}>
                <span className="w-7 text-center text-xl">{a.icon}</span>
                {a.label}
              </button>
            ))}
          {rename && (
            <button disabled={busy} className={item} onClick={() => setRenaming(true)}>
              <span className="w-7 text-center text-xl">✏️</span>
              שינוי שם
            </button>
          )}
          {list
            .filter((a) => a.danger)
            .map((a) => (
              <button key={a.label} disabled={busy} className={item + " text-red-700"} onClick={() => setConfirming(a)}>
                <span className="w-7 text-center text-xl">{a.icon}</span>
                {a.label}
              </button>
            ))}
          {error && <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>}
        </div>
      )}
    </Sheet>
  );
}
