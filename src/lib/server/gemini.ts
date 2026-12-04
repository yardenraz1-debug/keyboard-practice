// Minimal Gemini API client (Google AI Studio free tier), from Recipe Book. No SDK, just fetch.
import "server-only";
// The key lives only in Vercel's environment variables: GEMINI_API_KEY.

export interface GeminiImage {
  mimeType: string;
  /** base64, no "data:" prefix */
  data: string;
}

export class GeminiError extends Error {
  /** What each model answered ("gemini-3.8-flash: 429 ..."), for finding out why it failed. */
  detail = "";
  constructor(
    message: string,
    public code: "no-key" | "quota" | "blocked" | "bad-response" | "http" | "timeout",
  ) {
    super(message);
  }
}

const withDetail = (e: GeminiError, trail: string[]) => {
  e.detail = trail.join(" | ").slice(0, 900);
  return e;
};

/** The start of an error answer from Google (its message says what is wrong). */
async function errorText(res: Response): Promise<string> {
  try {
    const t = await res.text();
    const m = t.match(/"message"\s*:\s*"([^"]{0,180})/);
    return (m ? m[1] : t.slice(0, 180)).replace(/\s+/g, " ");
  } catch {
    return "";
  }
}

// GEMINI_BASE_URL only for local testing against a stand-in server.
const BASE = process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com";
const ENDPOINT = `${BASE}/v1beta/models`;

// Free-tier models, tried in order (a busy or retired model falls through to the next).
// Override with GEMINI_MODEL in Vercel if Google renames them.
const DEFAULT_MODELS = ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"];

/**
 * The key from Vercel, forgiving how it was pasted: spaces or line breaks around it, quotes, or the whole
 * line "GEMINI_API_KEY=...".
 */
export function geminiKey(): string {
  return (process.env.GEMINI_API_KEY ?? "")
    .trim()
    .replace(/^GEMINI_API_KEY\s*=\s*/i, "")
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/\s+/g, "");
}

export function aiEnabled(): boolean {
  return !!geminiKey();
}

/** Google's answer for a wrong key (it comes as 400, not 401). */
const badKey = (status: number, text: string) => (status === 400 || status === 403) && /API key not valid|API_KEY_INVALID|API key expired/i.test(text);
const BAD_KEY_MESSAGE = "מפתח ה-AI (GEMINI_API_KEY ב-Vercel) לא תקין לפי Google. צריך ליצור מפתח חדש ב-Google AI Studio ולהדביק אותו ב-Vercel.";

function models(): string[] {
  const own = process.env.GEMINI_MODEL?.split(",").map((m) => m.trim()).filter(Boolean) ?? [];
  return [...own, ...DEFAULT_MODELS.filter((m) => !own.includes(m))];
}

export type Part = { text: string } | { inlineData: GeminiImage } | { fileData: { mimeType?: string; fileUri: string } };

/**
 * Ask Gemini for JSON that follows `schema`. Returns the parsed object.
 * Tries the JSON-schema config first and falls back to plain JSON mode if a model rejects it.
 */
export async function generateJson<T>(opts: {
  system: string;
  parts: Part[];
  schema: object;
  timeoutMs?: number;
  /** Cap per model call (tests use a tiny one). */
  perCallMs?: number;
  /** How much the model reasons first (reading sheet music benefits from more). */
  thinking?: "LOW" | "MEDIUM" | "HIGH";
  /** Models to try first (before the usual list). */
  preferModels?: string[];
  /** Room for a long answer (a page of notes). */
  maxOutputTokens?: number;
  fetchImpl?: typeof fetch;
}): Promise<T> {
  const key = geminiKey();
  if (!key) throw new GeminiError("AI לא מוגדר (חסר GEMINI_API_KEY)", "no-key");
  const doFetch = opts.fetchImpl ?? fetch;
  const deadline = Date.now() + (opts.timeoutMs ?? 52_000);

  // Reading a page needs little reasoning: low thinking keeps answers fast (the default
  // "medium" thinking made pasted pages time out). Each later config drops a field in case a
  // model rejects it with 400.
  const configs = [
    { responseMimeType: "application/json", responseJsonSchema: opts.schema, temperature: 0.2, thinkingConfig: { thinkingLevel: opts.thinking ?? "LOW" } },
    { responseMimeType: "application/json", responseJsonSchema: opts.schema, temperature: 0.2 },
    { responseMimeType: "application/json", temperature: 0.2 },
  ].map((c) => (opts.maxOutputTokens ? { ...c, maxOutputTokens: opts.maxOutputTokens } : c));
  const PER_CALL_MS = opts.perCallMs ?? 28_000;

  let lastError: GeminiError | null = null;
  const trail: string[] = [];
  const prefer = (opts.preferModels ?? []).filter(Boolean);
  for (const model of [...prefer, ...models().filter((m) => !prefer.includes(m))]) {
    let busyRetry = true;
    for (let c = 0; c < configs.length; c++) {
      const left = deadline - Date.now();
      if (left < Math.min(3000, PER_CALL_MS)) throw withDetail(lastError ?? new GeminiError("ה-AI לא ענה בזמן", "timeout"), trail);
      const ctrl = new AbortController();
      // One slow model must not use up the whole time: cap each call, keep time for a faster model.
      const timer = setTimeout(() => ctrl.abort(), Math.min(left, PER_CALL_MS));
      let res: Response;
      try {
        res = await doFetch(`${ENDPOINT}/${model}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({
            systemInstruction: {
              parts: [
                {
                  // Plain JSON mode (second try): the schema goes into the instructions instead.
                  text: configs[c].responseJsonSchema ? opts.system : `${opts.system}\n\nReturn only JSON that matches this JSON Schema:\n${JSON.stringify(opts.schema)}`,
                },
              ],
            },
            contents: [{ role: "user", parts: opts.parts }],
            generationConfig: configs[c],
          }),
          signal: ctrl.signal,
        });
      } catch (e) {
        clearTimeout(timer);
        const timedOut = (e as Error).name === "AbortError";
        trail.push(`${model}: ${timedOut ? "timeout" : `fetch ${(e as Error).message}`.slice(0, 80)}`);
        lastError = new GeminiError(timedOut ? "ה-AI לא ענה בזמן" : "אין חיבור ל-AI", "timeout");
        break;
      }
      clearTimeout(timer);

      if (!res.ok) {
        const why = await errorText(res);
        trail.push(`${model}#${c}: ${res.status} ${why}`);
        if (badKey(res.status, why)) throw withDetail(new GeminiError(BAD_KEY_MESSAGE, "no-key"), trail);
      }
      if (res.status === 429) {
        lastError = new GeminiError("נגמרה המכסה החינמית של ה-AI לעכשיו. אפשר לנסות שוב בעוד דקה, או מחר", "quota");
        break; // next model has its own quota
      }
      if (res.status === 404) {
        lastError = new GeminiError(`המודל ${model} לא זמין`, "http");
        break; // model renamed or retired: next model
      }
      if (res.status === 400 && c < configs.length - 1) {
        lastError = new GeminiError("הבקשה נדחתה", "http");
        continue; // retry this model with a simpler config
      }
      if (res.status === 401 || res.status === 403) {
        throw withDetail(new GeminiError("מפתח ה-AI לא תקין. צריך לבדוק את GEMINI_API_KEY ב-Vercel", "no-key"), trail);
      }
      if ((res.status === 500 || res.status === 503 || res.status === 504) && busyRetry && deadline - Date.now() > 20_000) {
        // Busy for a moment ("model overloaded"): once more with this model.
        busyRetry = false;
        await new Promise((r) => setTimeout(r, 3000));
        c--;
        continue;
      }
      if (!res.ok) {
        lastError = new GeminiError(res.status >= 500 ? "ה-AI עמוס כרגע" : `שגיאת AI ${res.status}`, "http");
        break;
      }

      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
        promptFeedback?: { blockReason?: string };
      };
      if (data.promptFeedback?.blockReason) throw withDetail(new GeminiError("ה-AI סירב לקרוא את התוכן", "blocked"), trail);
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
      const parsed = parseJsonLoose(text);
      if (parsed === undefined) {
        trail.push(`${model}#${c}: unreadable answer (${data.candidates?.[0]?.finishReason ?? "?"}, ${text.length} chars)`);
        lastError = new GeminiError("תשובת ה-AI לא הייתה תקינה", "bad-response");
        continue;
      }
      return parsed as T;
    }
  }
  throw withDetail(lastError ?? new GeminiError("ה-AI לא זמין כרגע", "http"), trail);
}

export type Turn = { role: "user" | "model"; parts: Part[] };

/** A free-text answer (the kitchen assistant), with the same model fallbacks as generateJson. */
export async function generateText(opts: { system: string; contents: Turn[]; timeoutMs?: number; fetchImpl?: typeof fetch }): Promise<string> {
  const key = geminiKey();
  if (!key) throw new GeminiError("AI לא מוגדר (חסר GEMINI_API_KEY)", "no-key");
  const doFetch = opts.fetchImpl ?? fetch;
  const deadline = Date.now() + (opts.timeoutMs ?? 50_000);
  const configs = [{ temperature: 0.5, thinkingConfig: { thinkingLevel: "LOW" } }, { temperature: 0.5 }];
  let lastError: GeminiError | null = null;
  for (const model of models()) {
    for (let c = 0; c < configs.length; c++) {
      const left = deadline - Date.now();
      if (left < 3000) throw lastError ?? new GeminiError("ה-AI לא ענה בזמן", "timeout");
      let res: Response;
      try {
        res = await doFetch(`${ENDPOINT}/${model}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({ systemInstruction: { parts: [{ text: opts.system }] }, contents: opts.contents, generationConfig: configs[c] }),
          signal: AbortSignal.timeout(Math.min(left, 35_000)),
        });
      } catch (e) {
        lastError = new GeminiError((e as Error).name === "TimeoutError" || (e as Error).name === "AbortError" ? "ה-AI לא ענה בזמן" : "אין חיבור ל-AI", "timeout");
        break;
      }
      if (res.status === 429) {
        lastError = new GeminiError("נגמרה המכסה היומית החינמית של ה-AI, אפשר לנסות שוב מחר", "quota");
        break;
      }
      if (res.status === 404) {
        lastError = new GeminiError(`המודל ${model} לא זמין`, "http");
        break;
      }
      if (res.status === 400 || res.status === 403) {
        const why = await errorText(res.clone());
        if (badKey(res.status, why)) throw new GeminiError(BAD_KEY_MESSAGE, "no-key");
      }
      if (res.status === 400 && c < configs.length - 1) continue;
      if (res.status === 401 || res.status === 403) throw new GeminiError("מפתח ה-AI לא תקין. צריך לבדוק את GEMINI_API_KEY ב-Vercel", "no-key");
      if (!res.ok) {
        lastError = new GeminiError(`שגיאת AI ${res.status}`, "http");
        break;
      }
      const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[]; promptFeedback?: { blockReason?: string } };
      if (data.promptFeedback?.blockReason) throw new GeminiError("ה-AI סירב לענות על זה", "blocked");
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim() ?? "";
      if (text) return text;
      lastError = new GeminiError("תשובת ה-AI הייתה ריקה", "bad-response");
    }
  }
  throw lastError ?? new GeminiError("ה-AI לא זמין כרגע", "http");
}

export interface ToolDef {
  name: string;
  description: string;
  /** JSON Schema of the arguments. */
  schema: object;
}

export interface ToolReply {
  text: string;
  calls: { name: string; args: Record<string, unknown> }[];
}

/** JSON Schema -> the older OpenAPI-style schema some models want ("type": "OBJECT", no unions). */
function openApiSchema(s: unknown): unknown {
  if (!s || typeof s !== "object") return s;
  const o = { ...(s as Record<string, unknown>) };
  if (Array.isArray(o.type)) {
    const t = (o.type as string[]).find((x) => x !== "null") ?? "string";
    o.type = t;
    o.nullable = true;
  }
  if (typeof o.type === "string") o.type = (o.type as string).toUpperCase();
  delete o.maxItems;
  if (o.properties) o.properties = Object.fromEntries(Object.entries(o.properties as Record<string, unknown>).map(([k, v]) => [k, openApiSchema(v)]));
  if (o.items) o.items = openApiSchema(o.items);
  return o;
}

/**
 * A reply that may call one of `tools` (not used here yet). Falls back step by step:
 * JSON-schema tools, OpenAPI-style tools, and finally a plain text answer.
 */
export async function generateWithTools(opts: { system: string; contents: Turn[]; tools: ToolDef[]; timeoutMs?: number; fetchImpl?: typeof fetch }): Promise<ToolReply> {
  const key = geminiKey();
  if (!key) throw new GeminiError("AI לא מוגדר (חסר GEMINI_API_KEY)", "no-key");
  const doFetch = opts.fetchImpl ?? fetch;
  const deadline = Date.now() + (opts.timeoutMs ?? 55_000);
  const jsonTools = [{ functionDeclarations: opts.tools.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.schema })) }];
  const apiTools = [{ functionDeclarations: opts.tools.map((t) => ({ name: t.name, description: t.description, parameters: openApiSchema(t.schema) })) }];
  const attempts: { tools?: unknown; generationConfig: object }[] = [
    { tools: jsonTools, generationConfig: { temperature: 0.6, thinkingConfig: { thinkingLevel: "LOW" } } },
    { tools: jsonTools, generationConfig: { temperature: 0.6 } },
    { tools: apiTools, generationConfig: { temperature: 0.6 } },
    { generationConfig: { temperature: 0.6 } },
  ];
  let lastError: GeminiError | null = null;
  for (const model of models()) {
    for (let a = 0; a < attempts.length; a++) {
      const left = deadline - Date.now();
      if (left < 3000) throw lastError ?? new GeminiError("ה-AI לא ענה בזמן", "timeout");
      let res: Response;
      try {
        res = await doFetch(`${ENDPOINT}/${model}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({ systemInstruction: { parts: [{ text: opts.system }] }, contents: opts.contents, ...attempts[a] }),
          signal: AbortSignal.timeout(Math.min(left, 40_000)),
        });
      } catch (e) {
        lastError = new GeminiError((e as Error).name === "TimeoutError" || (e as Error).name === "AbortError" ? "ה-AI לא ענה בזמן" : "אין חיבור ל-AI", "timeout");
        break;
      }
      if (res.status === 429) {
        lastError = new GeminiError("נגמרה המכסה היומית החינמית של ה-AI, אפשר לנסות שוב מחר", "quota");
        break;
      }
      if (res.status === 404) {
        lastError = new GeminiError(`המודל ${model} לא זמין`, "http");
        break;
      }
      if (res.status === 400 || res.status === 403) {
        const why = await errorText(res.clone());
        if (badKey(res.status, why)) throw new GeminiError(BAD_KEY_MESSAGE, "no-key");
      }
      if (res.status === 400 && a < attempts.length - 1) continue;
      if (res.status === 401 || res.status === 403) throw new GeminiError("מפתח ה-AI לא תקין. צריך לבדוק את GEMINI_API_KEY ב-Vercel", "no-key");
      if (!res.ok) {
        lastError = new GeminiError(`שגיאת AI ${res.status}`, "http");
        break;
      }
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string; functionCall?: { name: string; args?: Record<string, unknown> } }[] } }[];
        promptFeedback?: { blockReason?: string };
      };
      if (data.promptFeedback?.blockReason) throw new GeminiError("ה-AI סירב לענות על זה", "blocked");
      const parts = data.candidates?.[0]?.content?.parts ?? [];
      const text = parts.map((p) => p.text ?? "").join("").trim();
      const calls = parts.filter((p) => p.functionCall).map((p) => ({ name: p.functionCall!.name, args: p.functionCall!.args ?? {} }));
      if (text || calls.length) return { text, calls };
      lastError = new GeminiError("תשובת ה-AI הייתה ריקה", "bad-response");
    }
  }
  throw lastError ?? new GeminiError("ה-AI לא זמין כרגע", "http");
}

/** JSON from a model reply, even when wrapped in ```json fences or extra words. */
export function parseJsonLoose(text: string): unknown {
  const t = text.trim();
  const candidates = [t, t.replace(/^```(?:json)?\s*|\s*```$/g, "")];
  const first = t.indexOf("{");
  const last = t.lastIndexOf("}");
  if (first >= 0 && last > first) candidates.push(t.slice(first, last + 1));
  for (const c of candidates) {
    try {
      return JSON.parse(c);
    } catch {
      /* next */
    }
  }
  return undefined;
}
