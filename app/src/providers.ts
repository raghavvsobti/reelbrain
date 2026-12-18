import type { ProviderId } from "./types";

export type ProviderInfo = {
  id: ProviderId;
  name: string;
  short: string;
  blurb: string;
  openLabel: string;
  keyUrl: string;
  keyPlaceholder: string;
  steps: string[];
  defaultModel: string;
  /** Tried in order when the chosen model keeps failing with a busy error. */
  fallbackModels: string[];
  builtInModels: string[];
};

export const PROVIDERS: Record<ProviderId, ProviderInfo> = {
  gemini: {
    id: "gemini",
    name: "Google Gemini",
    short: "Gemini",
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
  },
  groq: {
    id: "groq",
    name: "Groq",
    short: "Groq",
    blurb:
      "Fast and free, no card. Reads captions and audio, not video frames. YouTube videos without captions fail on Groq. Use Gemini for those.",
    openLabel: "Open Groq Console",
    keyUrl: "https://console.groq.com/keys",
    keyPlaceholder: "gsk_…",
    steps: [
      "Open Groq Console and sign up. Google sign-in works.",
      "Open API Keys and tap Create API Key.",
      "Name it Recap, copy the key and paste it below.",
    ],
    defaultModel: "llama-3.3-70b-versatile",
    fallbackModels: ["llama-3.1-8b-instant"],
    builtInModels: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"],
  },
};

export const PROVIDER_IDS = Object.keys(PROVIDERS) as ProviderId[];

/** Asks the provider which models the key can use. Throws on any failure. */
export async function listModels(provider: ProviderId, apiKey: string): Promise<string[]> {
  if (provider === "gemini") {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=100", {
      headers: { "x-goog-api-key": apiKey },
    });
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

  const res = await fetch("https://api.groq.com/openai/v1/models", {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return (data.data ?? [])
    .filter((m: { id: string; active?: boolean }) => m.active !== false && !/whisper|tts|guard|orpheus|playai|safeguard/i.test(m.id))
    .map((m: { id: string }) => m.id)
    .sort();
}
