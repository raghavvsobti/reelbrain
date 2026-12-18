import { PROMPT, parseSummary } from "./prompt";
import { ApiError, SummarizeError, failFromResponse } from "./retry";
import type { Summary } from "./types";

const BASE = "https://api.groq.com/openai/v1";
export const WHISPER_MODEL = "whisper-large-v3-turbo";
/** Groq's free tier rejects audio files above 25 MB. */
export const MAX_AUDIO_BYTES = 24 * 1024 * 1024;

export async function groqChat(
  apiKey: string,
  model: string,
  content: string,
  source: Summary["source"] = "video",
): Promise<Summary> {
  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: PROMPT },
        { role: "user", content },
      ],
    }),
  });
  if (!res.ok) return failFromResponse("Groq", res, { model });

  const data = await res.json();
  const text: string | undefined = data?.choices?.[0]?.message?.content;
  if (!text) throw new ApiError(502, "Groq returned nothing.");
  return parseSummary(text, source);
}

/** Sends a downloaded video or audio file to Groq's Whisper and returns the words spoken. */
export async function groqTranscribe(
  apiKey: string,
  fileUri: string,
  name = "reel.mp4",
  mime = "video/mp4",
): Promise<string> {
  const form = new FormData();
  // React Native uploads a file from its URI when given this shape.
  form.append("file", { uri: fileUri, name, type: mime } as unknown as Blob);
  form.append("model", WHISPER_MODEL);
  form.append("response_format", "json");

  const res = await fetch(`${BASE}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  if (!res.ok) return failFromResponse("Groq", res);
  const data = await res.json();
  const text = String(data?.text ?? "").trim();
  if (!text && data?.text === undefined) throw new SummarizeError("Groq returned no transcript.");
  return text;
}
