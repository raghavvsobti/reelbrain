export type Summary = {
  title: string;
  summary: string;
  keyPoints: string[];
  actionItems: string[];
  tags: string[];
  /** "caption" means Instagram hid the video and only the caption was summarized. */
  source: "video" | "caption";
};

export type ItemStatus = "pending" | "processing" | "ready" | "failed" | "saved";

export type Item = {
  id: string;
  url: string;
  platform: "youtube" | "instagram" | "other" | "file";
  /** A video file the person shared or picked. Missing on link items. */
  kind?: "link" | "file";
  fileUri?: string;
  fileName?: string;
  fileMime?: string;
  fileSize?: number;
  status: ItemStatus;
  createdAt: number;
  error?: string;
  /** What the app is doing right now, such as "Retry 1 of 3". */
  progress?: string;
  result?: Summary;
  folderId?: string;
  savedAt?: number;
};

export type Folder = { id: string; name: string; createdAt: number };

export type ProviderId = "gemini" | "groq";

export type Settings = {
  provider: ProviderId;
  keys: Record<ProviderId, string>;
  models: Record<ProviderId, string>;
};

export const DEFAULT_MODELS: Record<ProviderId, string> = {
  gemini: "gemini-flash-latest",
  groq: "llama-3.3-70b-versatile",
};
