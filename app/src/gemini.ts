import { notePrompt, parseSummary } from "./prompt";
import { ApiError, SummarizeError, failFromBody, failFromResponse, readJson } from "./retry";
import type { Part } from "./parts";
import { num, priced, type Meter } from "./cost";
import type { Summary } from "./types";

const API = "https://generativelanguage.googleapis.com/v1beta/models";

const SCHEMA = {
  type: "OBJECT",
  properties: {
    title: { type: "STRING" },
    takeaway: { type: "STRING" },
    summary: { type: "STRING" },
    keyPoints: { type: "ARRAY", items: { type: "STRING" } },
    sections: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { heading: { type: "STRING" }, items: { type: "ARRAY", items: { type: "STRING" } } },
        required: ["heading", "items"],
      },
    },
    actionItems: { type: "ARRAY", items: { type: "STRING" } },
    mentions: { type: "ARRAY", items: { type: "STRING" } },
    tags: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["title", "takeaway", "summary", "keyPoints", "sections", "actionItems", "mentions", "tags"],
};

/**
 * Thinking is the slowest part of a summary, so it is turned down.
 * Video stays at normal resolution. Low resolution made on-screen text unreadable, and notes lost detail.
 */
const FAST = {
  thinkingConfig: { thinkingLevel: "low" },
};

/** Calls generateContent. Retries once without the speed settings if a model does not accept them. */
async function generate(apiKey: string, model: string, spent: Meter, parts: object[], config: object): Promise<any> {
  const send = (generationConfig: object) =>
    fetch(`${API}/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig }),
    });

  let res = await send({ ...config, ...FAST });
  if (res.status === 400) {
    const body = await res.text().catch(() => "");
    if (!/thinking|media_?resolution/i.test(body)) return failFromBody("Gemini", 400, 0, body, { model });
    res = await send(config);
  }
  if (!res.ok) return failFromResponse("Gemini", res, { model });
  const data = await readJson(res, "Gemini");
  const u = data?.usageMetadata;
  if (u) {
    // The reply names the real model behind a "latest" name. Thinking is billed as output.
    const heard = (u.promptTokensDetails ?? []).find((d: { modality?: string }) => d.modality === "AUDIO");
    const input = num(u.promptTokenCount);
    spent(priced("gemini", data.modelVersion ?? model, input, num(u.candidatesTokenCount) + num(u.thoughtsTokenCount), Math.min(input, num(heard?.tokenCount))));
  }
  return data;
}

function replyText(data: any): string {
  return (data?.candidates?.[0]?.content?.parts ?? [])
    .filter((p: { thought?: boolean }) => !p.thought)
    .map((p: { text?: string }) => p.text ?? "")
    .join("")
    .trim();
}

/** Pictures, videos and words in the shape Gemini reads. */
export const geminiParts = (parts: Part[]): object[] =>
  parts.map((p) => ("text" in p ? p : { inline_data: { mime_type: p.mime, data: p.data } }));

export async function geminiGenerate(
  apiKey: string,
  model: string,
  spent: Meter,
  parts: object[],
  source: Summary["source"] = "video",
): Promise<Summary> {
  const data = await generate(apiKey, model, spent, [...parts, { text: notePrompt(source) }], {
    responseMimeType: "application/json",
    responseSchema: SCHEMA,
    temperature: 0.3,
  });
  const text = replyText(data);
  if (!text) {
    const reason: string | undefined = data?.promptFeedback?.blockReason ?? data?.candidates?.[0]?.finishReason;
    // An empty reply with no block reason is a hiccup. A block reason is final.
    if (!reason || reason === "STOP" || reason === "OTHER") throw new ApiError(502, "Gemini returned nothing.");
    throw new SummarizeError(`Gemini returned nothing (${reason}).`);
  }
  return parseSummary(text, source);
}

const WATCH_PROMPT =
  "Write down everything spoken in this video, word for word, in its original language. " +
  "Then add a section 'On screen:' with all text shown on screen, copied exactly, and a short description of what the video shows step by step. " +
  "Plain text only.";

/** Has Gemini watch a video and write down what it hears and sees. Feeds providers with no hearing. */
export async function geminiWatch(apiKey: string, model: string, spent: Meter, part: object): Promise<string> {
  const data = await generate(apiKey, model, spent, [part, { text: WATCH_PROMPT }], { temperature: 0 });
  const text = replyText(data);
  if (!text) throw new ApiError(502, "Gemini returned nothing.");
  return text;
}

/** One plain text request, such as building a note page. */
export async function geminiText(apiKey: string, model: string, spent: Meter, system: string, content: string): Promise<string> {
  const data = await generate(apiKey, model, spent, [{ text: system }, { text: content }], { temperature: 0.8, maxOutputTokens: 16000 });
  const text = replyText(data);
  if (!text) throw new ApiError(502, "Gemini returned nothing.");
  return text;
}

export type UploadedFile = { uri: string; mimeType: string };

const UPLOAD = "https://generativelanguage.googleapis.com/upload/v1beta/files";
const FILES = "https://generativelanguage.googleapis.com/v1beta";
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Uploads a video that is too big to send inline, through Gemini's Files API,
 * then waits until Google has finished processing it.
 */
export async function geminiUploadFile(
  apiKey: string,
  bytes: Uint8Array,
  mime: string,
  name: string,
): Promise<UploadedFile> {
  const start = await fetch(UPLOAD, {
    method: "POST",
    headers: {
      "x-goog-api-key": apiKey,
      "X-Goog-Upload-Protocol": "resumable",
      "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(bytes.byteLength),
      "X-Goog-Upload-Header-Content-Type": mime,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ file: { display_name: name } }),
  });
  if (!start.ok) return failFromResponse("Gemini", start);
  const uploadUrl = start.headers.get("x-goog-upload-url");
  if (!uploadUrl) throw new ApiError(502, "Gemini gave no upload address.");

  const sent = await fetch(uploadUrl, {
    method: "POST",
    headers: { "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize" },
    body: bytes as unknown as ArrayBuffer,
  });
  if (!sent.ok) return failFromResponse("Gemini", sent);

  let file = (await readJson(sent, "Gemini"))?.file;
  for (let i = 0; i < 30 && file?.state === "PROCESSING"; i++) {
    await sleep(2000);
    const r = await fetch(`${FILES}/${file.name}`, { headers: { "x-goog-api-key": apiKey } });
    if (!r.ok) return failFromResponse("Gemini", r);
    file = await readJson(r, "Gemini");
  }
  if (!file?.uri) throw new ApiError(502, "Gemini did not return the uploaded file.");
  if (file.state === "FAILED") throw new SummarizeError("Gemini could not read this video file.");
  if (file.state === "PROCESSING") throw new ApiError(504, "Gemini is still processing the video.");
  return { uri: file.uri, mimeType: file.mimeType ?? mime };
}
