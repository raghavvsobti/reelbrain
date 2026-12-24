export type Summary = {
  title: string;
  summary: string;
  keyPoints: string[];
  actionItems: string[];
  tags: string[];
  /** The one line to remember. Notes made before 1.3 have none. */
  takeaway?: string;
  /** Everything else worth keeping, grouped: ingredients, steps, numbers, a routine. */
  sections?: NoteSection[];
  /** Products, tools, people, books, apps and sites named in the video. */
  mentions?: string[];
  /** "caption" means Instagram hid the video and only the caption was summarized. */
  source: "video" | "caption";
};

export type NoteSection = { heading: string; items: string[] };

export type ItemStatus = "pending" | "processing" | "ready" | "failed" | "saved";

export type Item = {
  id: string;
  url: string;
  /** "note" is a note the person wrote by hand. */
  platform: "youtube" | "instagram" | "other" | "file" | "note";
  /** A video file the person shared or picked. Missing on link items. */
  kind?: "link" | "file";
  fileUri?: string;
  fileName?: string;
  fileMime?: string;
  fileSize?: number;
  status: ItemStatus;
  createdAt: number;
  error?: string;
  /** Automatic retries used so far, and when the next one runs. */
  autoRetries?: number;
  retryAt?: number;
  /** What the app is doing right now, such as "Retry 1 of 3". */
  progress?: string;
  result?: Summary;
  /** How long the last summary took, for the "Took 12 s" line. */
  tookMs?: number;
  folderId?: string;
  savedAt?: number;
  /** The versions the AI built from this note, by style id. The pages themselves are stored under their own keys. */
  pages?: Record<string, PageInfo>;
};

export type PageInfo = {
  state: "queued" | "building" | "ready" | "failed";
  /** Goes up with every new page, so open screens reload it. */
  version: number;
  error?: string;
  /** Kept here, so a page still shows right after its style is deleted. */
  name: string;
  look: NoteStyle["look"];
  /** A change the person asked for. The AI edits the page it already made. */
  ask?: string;
};

/** A prompt that says how a version of a note reads and looks. */
export type NoteStyle = {
  id: string;
  name: string;
  about: string;
  icon: string;
  look: "fun" | "clean" | "magazine";
  prompt: string;
};

export type Folder = { id: string; name: string; createdAt: number };

export type ProviderId = "gemini" | "groq" | "openrouter" | "mistral" | "openai" | "anthropic";

export type Settings = {
  provider: ProviderId;
  keys: Record<ProviderId, string>;
  models: Record<ProviderId, string>;
  /** True after the user logs in to Instagram inside the app. The cookies stay in the phone's WebView. */
  instagramLoggedIn?: boolean;
  /** Styles to build for every new note, by id. Missing means the fun page. */
  autoStyles?: string[];
  /** Changes to the built-in styles, by id. */
  styleEdits?: Record<string, Partial<NoteStyle>>;
  /** Styles the person made. */
  customStyles?: NoteStyle[];
  /** Which AI builds the pages. Missing means the one that writes the notes. */
  pageProvider?: ProviderId;
};
