import { PROMPT, parseSummary } from "./prompt";
import type { ProviderInfo } from "./providers";
import { ApiError, SummarizeError, failFromBody, failFromResponse, readJson } from "./retry";
import type { Summary } from "./types";

/** Whisper-style endpoints reject audio files above 25 MB. */
export const MAX_AUDIO_BYTES = 24 * 1024 * 1024;

/** Turns text into notes with any non-Gemini provider. */
export function chatSummary(
  p: ProviderInfo,
  apiKey: string,
  model: string,
  content: string,
  source: Summary["source"] = "video",
): Promise<Summary> {
  return p.kind === "anthropic"
    ? anthropicChat(p, apiKey, model, content, source)
    : openaiChat(p, apiKey, model, content, source);
}

async function openaiChat(
  p: ProviderInfo,
  apiKey: string,
  model: string,
  content: string,
  source: Summary["source"],
): Promise<Summary> {
  const base: Record<string, unknown> = {
    model,
    messages: [
      { role: "system", content: PROMPT },
      { role: "user", content },
    ],
  };
  const full = {
    ...base,
    ...(p.sendTemperature ? { temperature: 0.3 } : {}),
    ...(p.jsonMode ? { response_format: { type: "json_object" } } : {}),
  };
  const send = (body: object) =>
    fetch(`${p.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(body),
    });

  let res = await send(full);
  if (!res.ok && res.status === 400 && Object.keys(full).length > Object.keys(base).length) {
    // Some models refuse temperature or JSON mode. Try once with neither.
    const text = await res.text().catch(() => "");
    if (!/response_format|temperature|json/i.test(text)) return failFromBody(p.short, 400, 0, text, { model });
    res = await send(base);
  }
  if (!res.ok) return failFromResponse(p.short, res, { model });

  const data = await readJson(res, p.short);
  const text: string | undefined = data?.choices?.[0]?.message?.content;
  if (!text) throw new ApiError(502, `${p.short} returned nothing.`);
  return parseSummary(text, source);
}

async function anthropicChat(
  p: ProviderInfo,
  apiKey: string,
  model: string,
  content: string,
  source: Summary["source"],
): Promise<Summary> {
  const res = await fetch(`${p.baseUrl}/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      // Lets the web build call Claude from the browser. The phone app ignores CORS.
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({ model, max_tokens: 2000, system: PROMPT, messages: [{ role: "user", content }] }),
  });
  if (!res.ok) return failFromResponse(p.short, res, { model });

  const data = await readJson(res, p.short);
  const text = (data?.content ?? [])
    .filter((b: { type: string }) => b.type === "text")
    .map((b: { text: string }) => b.text)
    .join("");
  if (!text) throw new ApiError(502, `${p.short} returned nothing.`);
  return parseSummary(text, source);
}

/** Sends a video or audio file to a provider's speech-to-text and returns the words spoken. */
export async function transcribeAudio(
  p: ProviderInfo,
  apiKey: string,
  fileUri: string,
  name = "reel.mp4",
  mime = "video/mp4",
): Promise<string> {
  if (!p.transcribeModel) throw new SummarizeError(`${p.short} cannot transcribe audio.`);
  const form = new FormData();
  // React Native uploads a file from its URI when given this shape.
  form.append("file", { uri: fileUri, name, type: mime } as unknown as Blob);
  form.append("model", p.transcribeModel);
  form.append("response_format", "json");

  const res = await fetch(`${p.baseUrl}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  if (!res.ok) return failFromResponse(p.short, res);
  const data = await readJson(res, p.short);
  if (data?.text === undefined) throw new SummarizeError(`${p.short} returned no transcript.`);
  return String(data.text).trim();
}
