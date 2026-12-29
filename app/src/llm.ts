import { notePrompt, parseSummary } from "./prompt";
import type { ProviderInfo } from "./providers";
import { ApiError, SummarizeError, failFromBody, failFromResponse, readJson } from "./retry";
import type { Part } from "./parts";
import { num, priced, speechCost, type Meter } from "./cost";
import type { Summary } from "./types";

/** Whisper-style endpoints reject audio files above 25 MB. */
export const MAX_AUDIO_BYTES = 24 * 1024 * 1024;

type ChatOptions = { json?: boolean; maxTokens: number; temperature: number };

/** Turns text into notes with any non-Gemini provider. */
export async function chatSummary(
  p: ProviderInfo,
  apiKey: string,
  model: string,
  spent: Meter,
  content: string | Part[],
  source: Summary["source"] = "video",
): Promise<Summary> {
  return parseSummary(await chatText(p, apiKey, model, spent, notePrompt(source), content, { json: true, // Ten full slides make a long note.
    maxTokens: source === "pictures" ? 8000 : 4000, temperature: 0.3 }), source);
}

/** Sends one system prompt and one message. Returns the reply as text. */
export function chatText(
  p: ProviderInfo,
  apiKey: string,
  model: string,
  spent: Meter,
  system: string,
  content: string | Part[],
  o: ChatOptions,
): Promise<string> {
  return p.kind === "anthropic" ? anthropicChat(p, apiKey, model, spent, system, content, o) : openaiChat(p, apiKey, model, spent, system, content, o);
}

function openaiPart(p: ProviderInfo, x: Part): object {
  if ("text" in x) return { type: "text", text: x.text };
  // OpenAI shrinks pictures unless told not to, and small print gets lost.
  return { type: "image_url", image_url: { url: `data:${x.mime};base64,${x.data}`, ...(p.id === "openai" ? { detail: "high" } : {}) } };
}

function anthropicPart(x: Part): object {
  return "text" in x ? { type: "text", text: x.text } : { type: "image", source: { type: "base64", media_type: x.mime, data: x.data } };
}

async function openaiChat(
  p: ProviderInfo,
  apiKey: string,
  model: string,
  spent: Meter,
  system: string,
  content: string | Part[],
  o: ChatOptions,
): Promise<string> {
  const base: Record<string, unknown> = {
    model,
    messages: [
      { role: "system", content: system },
      { role: "user", content: typeof content === "string" ? content : content.map((x) => openaiPart(p, x)) },
    ],
  };
  const full = {
    ...base,
    ...(p.sendTemperature ? { temperature: o.temperature } : {}),
    ...(o.json && p.jsonMode ? { response_format: { type: "json_object" } } : {}),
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
  const u = data?.usage;
  if (u) {
    const use = priced(p.id, model, num(u.prompt_tokens), num(u.completion_tokens));
    // OpenRouter says what it charged.
    spent(p.id === "openrouter" && typeof u.cost === "number" ? { ...use, usd: u.cost } : use);
  }
  const text: string | undefined = data?.choices?.[0]?.message?.content;
  if (!text) throw new ApiError(502, `${p.short} returned nothing.`);
  return text;
}

async function anthropicChat(
  p: ProviderInfo,
  apiKey: string,
  model: string,
  spent: Meter,
  system: string,
  content: string | Part[],
  o: ChatOptions,
): Promise<string> {
  const res = await fetch(`${p.baseUrl}/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      // Lets the web build call Claude from the browser. The phone app ignores CORS.
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({ model, max_tokens: o.maxTokens, system, messages: [{ role: "user", content: typeof content === "string" ? content : content.map(anthropicPart) }] }),
  });
  if (!res.ok) return failFromResponse(p.short, res, { model });

  const data = await readJson(res, p.short);
  if (data?.usage) spent(priced(p.id, model, num(data.usage.input_tokens), num(data.usage.output_tokens)));
  const text = (data?.content ?? [])
    .filter((b: { type: string }) => b.type === "text")
    .map((b: { text: string }) => b.text)
    .join("");
  if (!text) throw new ApiError(502, `${p.short} returned nothing.`);
  return text;
}

/** Sends a video or audio file to a provider's speech-to-text and returns the words spoken. */
export async function transcribeAudio(
  p: ProviderInfo,
  apiKey: string,
  spent: Meter,
  fileUri: string,
  name = "reel.mp4",
  mime = "video/mp4",
): Promise<string> {
  if (!p.transcribeModel) throw new SummarizeError(`${p.short} cannot transcribe audio.`);
  const form = new FormData();
  // React Native uploads a file from its URI when given this shape.
  form.append("file", { uri: fileUri, name, type: mime } as unknown as Blob);
  form.append("model", p.transcribeModel);
  // The long form also gives the length of the audio, which is what gets billed.
  form.append("response_format", "verbose_json");

  const res = await fetch(`${p.baseUrl}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  if (!res.ok) return failFromResponse(p.short, res);
  const data = await readJson(res, p.short);
  spent({ input: 0, output: 0, usd: speechCost(num(data?.duration)) });
  if (data?.text === undefined) throw new SummarizeError(`${p.short} returned no transcript.`);
  return String(data.text).trim();
}
