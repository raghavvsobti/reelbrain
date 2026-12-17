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
  platform: "youtube" | "instagram" | "other";
  status: ItemStatus;
  createdAt: number;
  error?: string;
  result?: Summary;
  folderId?: string;
  savedAt?: number;
};

export type Folder = { id: string; name: string; createdAt: number };

export type Settings = { apiKey: string; model: string };

export const DEFAULT_MODEL = "gemini-flash-latest";
