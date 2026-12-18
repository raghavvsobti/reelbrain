import { ApiError, SummarizeError } from "./retry";
import type { Summary } from "./types";

export const PROMPT = `You turn short videos into study notes.
Read or watch the content and return JSON with:
- title: a clear title, max 8 words
- summary: 2 to 4 sentences on what the video teaches
- keyPoints: 3 to 8 specific points, each one sentence, with numbers, names and steps kept
- actionItems: 0 to 5 things the viewer should do, each starting with a verb
- tags: 1 to 4 lowercase topic tags
Write in English. Use plain words. If the content has no real lesson, say so in the summary.
Return only the JSON object.`;

function arr(v: unknown): string[] {
  return Array.isArray(v) ? v.map(String).filter(Boolean) : [];
}

/** Reads the model's JSON, even when it wraps it in text or code fences. */
export function parseSummary(raw: string, source: Summary["source"] = "video"): Summary {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) throw new SummarizeError("The model returned no notes. Tap Retry.");
  let p: Record<string, unknown>;
  try {
    p = JSON.parse(raw.slice(start, end + 1));
  } catch {
    // A cut-off or garbled reply is usually a one-off. Worth another try.
    throw new ApiError(502, "The model returned unreadable output.");
  }
  return {
    title: String(p.title ?? "Untitled"),
    summary: String(p.summary ?? ""),
    keyPoints: arr(p.keyPoints),
    actionItems: arr(p.actionItems),
    tags: arr(p.tags),
    source,
  };
}
