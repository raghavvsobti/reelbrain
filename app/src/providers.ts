import type { ProviderId } from "./types";

/** gemini: watches video. openai: any OpenAI-style chat API. anthropic: Claude's Messages API. */
export type ProviderKind = "gemini" | "openai" | "anthropic";

export type ProviderInfo = {
  id: ProviderId;
  name: string;
  short: string;
  kind: ProviderKind;
  baseUrl: string;
  free: boolean;
  blurb: string;
  openLabel: string;
  keyUrl: string;
  keyPlaceholder: string;
  steps: string[];
  defaultModel: string;
  /** Tried in order when the chosen model keeps failing with a busy error. */
  fallbackModels: string[];
  builtInModels: string[];
  /** Models that can pick a chat model out of a fresh list. First match wins. */
  prefer: RegExp[];
  /** Send temperature. Some newer models only accept their default. */
  sendTemperature: boolean;
  /** Ask for JSON mode. Retried without it if the model refuses. */
  jsonMode: boolean;
  /** Speech-to-text model on this provider. Missing means it cannot hear audio. */
  transcribeModel?: string;
  /** Reads pictures. Missing means words only. */
  vision?: boolean;
  /** Keeps only chat models when listing. */
  keepModel: (id: string) => boolean;
};

export const PROVIDERS: Record<ProviderId, ProviderInfo> = {
  gemini: {
    id: "gemini",
    name: "Google Gemini",
    short: "Gemini",
    kind: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    free: true,
    blurb:
      "Watches the video itself, so results are best. The free tier has daily limits and returns 503 when Google is busy.",
    openLabel: "Open Google AI Studio",
    keyUrl: "https://aistudio.google.com/apikey",
    keyPlaceholder: "AIza…",
    steps: [
      "Open Google AI Studio and sign in with Google.",
      "Tap Create API key.",
      "Copy the key and paste it below.",
    ],
    defaultModel: "gemini-flash-latest",
    fallbackModels: ["gemini-flash-lite-latest"],
    builtInModels: ["gemini-flash-latest", "gemini-flash-lite-latest", "gemini-pro-latest"],
    prefer: [/flash-latest/, /flash/],
    sendTemperature: true,
    jsonMode: true,
    vision: true,
    keepModel: () => true,
  },
  groq: {
    id: "groq",
    name: "Groq",
    short: "Groq",
    kind: "openai",
    baseUrl: "https://api.groq.com/openai/v1",
    free: true,
    blurb:
      "Fast and free, no card. Reads captions and audio, not video frames. YouTube videos without captions fail on Groq. Use Gemini for those.",
    openLabel: "Open Groq Console",
    keyUrl: "https://console.groq.com/keys",
    keyPlaceholder: "gsk_…",
    steps: [
      "Open Groq Console and sign up. Google sign-in works.",
      "Open API Keys and tap Create API Key.",
      "Name it Reelbrain, copy the key and paste it below.",
    ],
    defaultModel: "llama-3.3-70b-versatile",
    fallbackModels: ["llama-3.1-8b-instant"],
    builtInModels: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"],
    prefer: [/llama-3\.3-70b/],
    sendTemperature: true,
    jsonMode: true,
    transcribeModel: "whisper-large-v3-turbo",
    keepModel: (id) => !/whisper|tts|guard|orpheus|playai|safeguard/i.test(id),
  },
  openrouter: {
    id: "openrouter",
    name: "OpenRouter",
    short: "OpenRouter",
    kind: "openai",
    baseUrl: "https://openrouter.ai/api/v1",
    free: true,
    blurb:
      "One key, many models. The list shows the free ones, which allow about 50 requests a day. Reads captions and audio, not video frames. For Reel audio, Reelbrain borrows your Gemini or Groq key.",
    openLabel: "Open OpenRouter",
    keyUrl: "https://openrouter.ai/keys",
    keyPlaceholder: "sk-or-…",
    steps: [
      "Open OpenRouter and sign up.",
      "Open Keys and tap Create Key.",
      "Copy the key and paste it below.",
    ],
    defaultModel: "meta-llama/llama-3.3-70b-instruct:free",
    fallbackModels: ["openai/gpt-oss-120b:free"],
    builtInModels: ["meta-llama/llama-3.3-70b-instruct:free", "openai/gpt-oss-120b:free"],
    prefer: [/llama-3\.3-70b.*:free/, /:free/],
    sendTemperature: true,
    jsonMode: false,
    keepModel: (id) => id.endsWith(":free"),
  },
  mistral: {
    id: "mistral",
    name: "Mistral",
    short: "Mistral",
    kind: "openai",
    baseUrl: "https://api.mistral.ai/v1",
    free: true,
    blurb:
      "Free Experiment plan. It needs a verified phone number, no card. Mistral may use free-plan requests to train its models. Reads captions, not video. For Reel audio, Reelbrain borrows your Gemini or Groq key.",
    openLabel: "Open Mistral Console",
    keyUrl: "https://console.mistral.ai/api-keys",
    keyPlaceholder: "Paste key",
    steps: [
      "Open Mistral Console and sign up.",
      "Open Subscription, pick Experiment for free and verify your phone number.",
      "Open API Keys, create a key and paste it below.",
    ],
    defaultModel: "mistral-small-latest",
    fallbackModels: [],
    builtInModels: ["mistral-small-latest", "mistral-medium-latest", "mistral-large-latest"],
    prefer: [/mistral-small-latest/, /small/],
    sendTemperature: true,
    jsonMode: true,
    vision: true,
    keepModel: (id) => !/embed|moderation|ocr|voxtral|transcri/i.test(id),
  },
  openai: {
    id: "openai",
    name: "ChatGPT (OpenAI)",
    short: "OpenAI",
    kind: "openai",
    baseUrl: "https://api.openai.com/v1",
    free: false,
    blurb:
      "Paid. OpenAI has no free API tier, so add prepaid credit first. A summary is short, so it costs little. Reads captions, not video. For Reel audio, Reelbrain borrows your Gemini or Groq key.",
    openLabel: "Open OpenAI Platform",
    keyUrl: "https://platform.openai.com/api-keys",
    keyPlaceholder: "sk-…",
    steps: [
      "Open OpenAI Platform and sign in.",
      "Open Billing and add a few dollars of credit.",
      "Open API keys, create a key and paste it below.",
    ],
    defaultModel: "gpt-6-luna",
    fallbackModels: ["gpt-6.1-terra"],
    builtInModels: ["gpt-6-luna", "gpt-6.1-terra"],
    prefer: [/luna/, /nano/, /mini/],
    sendTemperature: false,
    jsonMode: true,
    vision: true,
    keepModel: (id) =>
      /^(gpt|o\d|chatgpt)/i.test(id) &&
      !/audio|realtime|transcribe|tts|image|embed|moderation|search|live|translate|whisper/i.test(id),
  },
  anthropic: {
    id: "anthropic",
    name: "Claude (Anthropic)",
    short: "Claude",
    kind: "anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    free: false,
    blurb:
      "Paid. Anthropic has no free API tier, so add prepaid credit first. A summary is short, so it costs little. Reads captions, not video. For Reel audio, Reelbrain borrows your Gemini or Groq key.",
    openLabel: "Open Anthropic Console",
    keyUrl: "https://console.anthropic.com/settings/keys",
    keyPlaceholder: "sk-ant-…",
    steps: [
      "Open Anthropic Console and sign in.",
      "Open Billing and add a few dollars of credit.",
      "Open API keys, create a key and paste it below.",
    ],
    defaultModel: "claude-haiku-5-5",
    fallbackModels: ["claude-sonnet-5-5"],
    builtInModels: ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"],
    prefer: [/haiku/],
    sendTemperature: false,
    jsonMode: false,
    vision: true,
    keepModel: () => true,
  },
};

export const PROVIDER_IDS = Object.keys(PROVIDERS) as ProviderId[];

export const DEFAULT_MODELS = Object.fromEntries(
  PROVIDER_IDS.map((id) => [id, PROVIDERS[id].defaultModel]),
) as Record<ProviderId, string>;

export const emptyKeys = () => Object.fromEntries(PROVIDER_IDS.map((id) => [id, ""])) as Record<ProviderId, string>;

/** Picks the best chat model from a fresh list. */
export function pickModel(p: ProviderInfo, names: string[]): string {
  for (const re of p.prefer) {
    const hit = names.find((n) => re.test(n));
    if (hit) return hit;
  }
  return names[0];
}

/** Asks the provider which models the key can use. Throws on any failure. */
export async function listModels(provider: ProviderId, apiKey: string): Promise<string[]> {
  const p = PROVIDERS[provider];

  if (p.kind === "gemini") {
    const res = await fetch(`${p.baseUrl}/models?pageSize=100`, { headers: { "x-goog-api-key": apiKey } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return (data.models ?? [])
      .filter(
        (m: { name: string; supportedGenerationMethods?: string[] }) =>
          m.name.includes("gemini") && m.supportedGenerationMethods?.includes("generateContent"),
      )
      .map((m: { name: string }) => m.name.replace(/^models\//, ""))
      .sort();
  }

  const headers: Record<string, string> =
    p.kind === "anthropic"
      ? { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" }
      : { Authorization: `Bearer ${apiKey}` };
  const res = await fetch(`${p.baseUrl}/models${p.kind === "anthropic" ? "?limit=100" : ""}`, { headers });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return (data.data ?? [])
    .filter((m: { id: string; active?: boolean }) => m.active !== false && p.keepModel(m.id))
    .map((m: { id: string }) => m.id)
    .sort();
}
