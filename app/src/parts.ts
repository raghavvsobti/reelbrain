/** One piece of a message to an AI: words, or a picture or video as base64. */
export type Part = { text: string } | { mime: string; data: string };

/** Keeps a whole request under Gemini's 20 MB limit. Counted in base64 characters. */
export const MAX_PARTS = 18 * 1024 * 1024;

export const partsSize = (parts: Part[]) => parts.reduce((n, p) => n + ("text" in p ? p.text.length : p.data.length), 0);
