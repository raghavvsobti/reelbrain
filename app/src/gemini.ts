import { PROMPT, parseSummary } from "./prompt";
import { ApiError, SummarizeError, failFromResponse, readJson } from "./retry";
import type { Summary } from "./types";

const API = "https://generativelanguage.googleapis.com/v1beta/models";

const SCHEMA = {
  type: "OBJECT",
  properties: {
    title: { type: "STRING" },
    summary: { type: "STRING" },
    keyPoints: { type: "ARRAY", items: { type: "STRING" } },
    actionItems: { type: "ARRAY", items: { type: "STRING" } },
    tags: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["title", "summary", "keyPoints", "actionItems", "tags"],
};

export async function geminiGenerate(
  apiKey: string,
  model: string,
  parts: object[],
  source: Summary["source"] = "video",
): Promise<Summary> {
  const res = await fetch(`${API}/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [...parts, { text: PROMPT }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: SCHEMA,
        temperature: 0.3,
      },
    }),
  });
  if (!res.ok) return failFromResponse("Gemini", res, { model });

  const data = await readJson(res, "Gemini");
  const text: string | undefined = data?.candidates?.[0]?.content?.parts
    ?.map((p: { text?: string }) => p.text ?? "")
    .join("");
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
  "Then add a section 'On screen:' with any important on-screen text and two or three sentences on what the video shows. " +
  "Plain text only.";

/** Has Gemini watch a video and write down what it hears and sees. Feeds providers with no hearing. */
export async function geminiWatch(apiKey: string, model: string, part: object): Promise<string> {
  const res = await fetch(`${API}/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [part, { text: WATCH_PROMPT }] }],
      generationConfig: { temperature: 0 },
    }),
  });
  if (!res.ok) return failFromResponse("Gemini", res, { model });
  const data = await readJson(res, "Gemini");
  const text: string = (data?.candidates?.[0]?.content?.parts ?? [])
    .map((p: { text?: string }) => p.text ?? "")
    .join("")
    .trim();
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
