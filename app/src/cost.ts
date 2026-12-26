import type { ProviderId, Spend, Usage } from "./types";

// What each AI request used, and what it costs at the provider's list price.

/** List prices in US dollars for one million tokens: [input, output, audio input]. Checked on this day. */
export const PRICES_CHECKED = "26 Dec 2026";
type Rate = [number, number, number?];

function rate(provider: ProviderId, model: string, input: number, now: number): Rate | null {
  const m = model.replace(/^models\//, "").toLowerCase();
  const is = (s: string) => m === s || m.startsWith(s + "-");
  switch (provider) {
    case "gemini":
      // Longer names first: "flash-lite" also starts like "flash".
      if (is("gemini-3.5-flash-lite")) return [0.3, 2.5];
      if (is("gemini-3.1-flash-lite")) return [0.25, 1.5, 0.5];
      if (is("gemini-2.5-flash-lite")) return [0.1, 0.4, 0.3];
      // Google doubles these two on 1 January 2027.
      if (m === "gemini-3.8-flash" || m === "gemini-3.6-flash") return now < Date.UTC(2027, 0, 1) ? [0.75, 3.75] : [1.5, 7.5];
      if (is("gemini-3-flash-preview")) return [0.5, 3, 1];
      if (is("gemini-4-carbon")) return [4, 20];
      if (is("gemini-4-neon")) return [3, 15];
      if (is("gemini-4-hydrogen") || is("gemini-helium")) return [1.5, 7.5];
      if (is("gemini-3.1-pro-preview")) return input > 200_000 ? [4, 18] : [2, 12];
      return null;
    case "openai":
      if (is("gpt-6-luna")) return [0.1, 0.5];
      if (m === "gpt-6.1-terra") return [1, 5];
      return null;
    case "anthropic":
      if (is("claude-haiku-5-5")) return input > 100_000 ? [0.5, 2.5] : [0.1, 0.5];
      if (is("claude-sonnet-5-5")) return [2, 10];
      if (is("claude-opus-5-5")) return [4, 20];
      return null;
    case "groq":
      if (m === "llama-3.3-70b-versatile") return [0.59, 0.79];
      if (m === "llama-3.1-8b-instant") return [0.05, 0.08];
      if (m === "openai/gpt-oss-120b") return [0.15, 0.6];
      return null;
    case "mistral":
      if (m === "mistral-small-latest") return [0.15, 0.6];
      if (m === "mistral-medium-latest") return [1.5, 7.5];
      return null;
    case "openrouter":
      return m.endsWith(":free") ? [0, 0] : null;
  }
}

/** Groq bills speech by the hour, with 10 seconds as the smallest request. */
const WHISPER_PER_HOUR = 0.04;
export const speechCost = (seconds: number) => (Math.max(10, seconds) / 3600) * WHISPER_PER_HOUR;

/** Called once for every reply an AI sends, also for replies the app has to throw away. */
export type Meter = (use: Usage) => void;

/** Works out one request. usd is undefined when the price of the model is not known. */
export function priced(provider: ProviderId, model: string, input: number, output: number, audio = 0, now = Date.now()): Usage {
  const r = rate(provider, model, input, now);
  const usd = r ? ((input - audio) * r[0] + audio * (r[2] ?? r[0]) + output * r[1]) / 1e6 : undefined;
  return { input, output, usd };
}

export const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x > 0 ? x : 0);

const ZERO: Spend = { name: "", calls: 0, input: 0, output: 0, usd: 0 };

export const addUse = (s: Spend | undefined, name: string, u: Usage): Spend => {
  const b = s ?? ZERO;
  return {
    name,
    calls: b.calls + 1,
    input: b.input + u.input,
    output: b.output + u.output,
    usd: b.usd + (u.usd ?? 0),
    ...(b.unpriced || u.usd === undefined ? { unpriced: true } : {}),
  };
};

export const total = (all: Spend[]): Spend =>
  all.reduce<Spend>(
    (a, b) => ({
      name: "",
      calls: a.calls + b.calls,
      input: a.input + b.input,
      output: a.output + b.output,
      usd: a.usd + b.usd,
      ...(a.unpriced || b.unpriced ? { unpriced: true } : {}),
    }),
    ZERO,
  );

/** "$0.0031", "under $0.0001", or "price unknown". */
export function money(s: Spend): string {
  if (s.unpriced && s.usd === 0) return "price unknown";
  const plus = s.unpriced ? "+" : "";
  if (s.usd === 0) return "$0";
  if (s.usd < 0.0001) return "under $0.0001";
  return `$${s.usd.toFixed(s.usd < 1 ? 4 : 2)}${plus}`;
}

/** "840", "12.4k", "1.2M" */
export function tokens(n: number): string {
  if (n < 1000) return String(n);
  if (n < 999_500) return `${(n / 1000).toFixed(n < 99_950 ? 1 : 0).replace(/\.0$/, "")}k`;
  return `${(n / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
}
