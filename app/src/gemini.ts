import { PROMPT, parseSummary } from "./prompt";
import { ApiError, SummarizeError, failFromResponse } from "./retry";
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

  const data = await res.json();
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
