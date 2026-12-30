import { playStore } from "./play";
import { Platform } from "react-native";
import { discardVideo, readVideo, readVideoBase64, videoSize } from "./files";
import { geminiGenerate, geminiParts, geminiText, geminiUploadFile, geminiWatch } from "./gemini";
import { MAX_AUDIO_BYTES, chatSummary, chatText, transcribeAudio } from "./llm";
import { changeInput, cleanPage, pageInput, pagePrompt } from "./page";
import { IMPROVE_PROMPT, cleanPrompt } from "./styles";
import { summaryToText } from "./prompt";
import { UA, resolveInstagram, toBase64 } from "./instagram";
import { contextText, fetchYoutubeContext } from "./context";
import type { InstagramMedia, Slide } from "./instagram";
import { MAX_PARTS, partsSize, type Part } from "./parts";
import { readPicture } from "./pictures";
import { readWebPage } from "./webpage";
import { detectPlatform, youtubeWatchUrl } from "./links";
import { PROVIDERS, PROVIDER_IDS, type ProviderInfo } from "./providers";
import { ApiError, OFFLINE_MESSAGE, SummarizeError, describeFailure, isNetworkError, isRetryable, withRetry } from "./retry";
import type { Meter } from "./cost";
import type { Item, NoteStyle, Settings, Summary } from "./types";
import { fetchYoutubeTranscript } from "./youtube";

export { SummarizeError };
export { shortcodeToMediaId } from "./instagram";

type Status = (message: string) => void;

// Inline video is sent as base64, which adds a third. Keep the request under Google's 20 MB limit.
const MAX_INLINE_BYTES = 14 * 1024 * 1024;
const NO_MEDIA = "Instagram blocked this post. Log in to Instagram in Settings, or share the video file.";

/** A problem with the video file that still lets us fall back to the caption. */
class SkipMedia extends Error {}

type LocalVideo = { uri: string; name: string; mime: string; size: number };
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

export async function summarizeItem(
  item: Item,
  settings: Settings,
  onStatus: Status = () => {},
  spent: Meter = () => {},
): Promise<Summary> {
  const provider = PROVIDERS[settings.provider];
  const key = settings.keys[settings.provider];
  if (!key)
    throw new SummarizeError(`Add your ${provider.free ? "free " : ""}${provider.short} key in Settings first.`);
  const model = settings.models[settings.provider] || provider.defaultModel;

  if (item.kind === "file") {
    if (!item.fileUri) throw new SummarizeError("The video file is missing. Share it again.");
    const video: LocalVideo = {
      uri: item.fileUri,
      name: item.fileName ?? "video.mp4",
      mime: item.fileMime ?? "video/mp4",
      size: item.fileSize ?? 0,
    };
    return provider.kind === "gemini"
      ? geminiFromFile(video, key, model, onStatus, spent)
      : textFromFile(provider, settings, video, key, model, onStatus, spent);
  }

  if (item.kind === "pictures") return fromPictures(item, provider, settings, onStatus, spent);
  if (item.kind === "text") {
    if (!item.text?.trim()) throw new SummarizeError("The text is empty.");
    onStatus(`${provider.short} is tidying your note…`);
    return write({ p: provider, key, model }, [{ text: item.text }], "text", onStatus, spent);
  }

  const url = item.url;
  if (playStore && detectPlatform(url) !== "other") {
    throw new SummarizeError("For social videos in the Play build, share a file you own or have permission to use, a screenshot, or your own notes instead. Automatic social-media retrieval is not available.");
  }
  if (detectPlatform(url) === "other") {
    onStatus("Reading the page…");
    const page = await withRetry(() => readWebPage(url), (n, of) => onStatus(`The page did not answer. Retry ${n} of ${of}…`));
    onStatus(`Summarizing with ${provider.short}…`);
    return write({ p: provider, key, model }, [{ text: [page.title && `Page title: ${page.title}`, `Address: ${url}`, "", page.text].filter((x) => x !== undefined).join("\n") }], "page", onStatus, spent);
  }
  return provider.kind === "gemini"
    ? viaGemini(url, settings, key, model, onStatus, spent)
    : viaText(provider, settings, url, key, model, onStatus, spent);
}

/**
 * Calls the model with retries. When the chosen model stays busy, moves to the
 * provider's fallback model and retries there.
 */
async function runWithFallback<T>(
  provider: ProviderInfo,
  chosen: string,
  call: (model: string) => Promise<T>,
  onStatus: Status,
): Promise<T> {
  const models = [chosen, ...provider.fallbackModels.filter((m) => m !== chosen)];
  let last: unknown;
  for (let i = 0; i < models.length; i++) {
    try {
      return await withRetry(
        () => call(models[i]),
        (n, of, e) => onStatus(`${provider.short} is busy (${describeFailure(e)}). Retry ${n} of ${of}…`),
      );
    } catch (e) {
      last = e;
      if (!isRetryable(e)) throw e;
      // Offline: another model will not help.
      if (isNetworkError(e)) throw new SummarizeError(OFFLINE_MESSAGE, true);
      if (i < models.length - 1) onStatus(`${models[i]} is busy. Trying ${models[i + 1]}…`);
    }
  }
  throw new SummarizeError(
    `${provider.short} is overloaded (${describeFailure(last)}). Tried ${models.join(" and ")}. Tap Retry later, or switch provider in Settings.`,
    true,
  );
}

/** The AI that builds note pages: the chosen one if it has a key, else the one that writes the notes. */
export function pageMaker(settings: Settings): ProviderInfo {
  const id = settings.pageProvider;
  return PROVIDERS[id && settings.keys[id] ? id : settings.provider];
}

/** One text request to the AI that builds pages, with retries. */
async function askMaker<T>(settings: Settings, spent: Meter, system: string, input: string, maxTokens: number, read: (reply: string) => T): Promise<T> {
  const p = pageMaker(settings);
  const key = settings.keys[p.id];
  if (!key) throw new SummarizeError(`Add your ${p.short} key in Settings first.`);
  return runWithFallback(
    p,
    settings.models[p.id] || p.defaultModel,
    async (m) =>
      read(
        p.kind === "gemini"
          ? await geminiText(key, m, spent, system, input)
          : await chatText(p, key, m, spent, system, input, { maxTokens, temperature: 0.8 }),
      ),
    () => {},
  );
}

/** Builds one version of a note, or changes the page it already has. Works from text, so it never needs the video. */
export function buildPage(
  note: Summary,
  url: string,
  style: Pick<NoteStyle, "name" | "prompt">,
  settings: Settings,
  change?: { page: string; ask: string },
  spent: Meter = () => {},
): Promise<string> {
  const text = summaryToText(note, url);
  return askMaker(settings, spent, pagePrompt(style), change ? changeInput(text, change.page, change.ask) : pageInput(text), 12000, cleanPage);
}

/** Has the AI rewrite a style prompt. wish is what the person wants changed, if anything. */
export function improvePrompt(name: string, prompt: string, wish: string, settings: Settings, spent: Meter = () => {}): Promise<string> {
  const input = [`Style name: ${name || "My style"}`, "", "Their instructions:", prompt.trim() || "(none yet)", ...(wish.trim() ? ["", `The change they want: ${wish.trim()}`] : [])].join("\n");
  return askMaker(settings, spent, IMPROVE_PROMPT, input, 1500, (r) => {
    const t = cleanPrompt(r);
    if (t.length < 20) throw new ApiError(502, "The model returned nothing useful.");
    return t;
  });
}

type Writer = { p: ProviderInfo; key: string; model: string };

/** Writes the note from words and pictures, with any provider. */
function write(w: Writer, parts: Part[], source: Summary["source"], onStatus: Status, spent: Meter): Promise<Summary> {
  // Plain words go out as plain text. Some models accept nothing else.
  const flat = parts.every((x): x is { text: string } => "text" in x) ? parts.map((x) => x.text).join("\n\n") : null;
  return runWithFallback(
    w.p,
    w.model,
    (m) => (w.p.kind === "gemini" ? geminiGenerate(w.key, m, spent, geminiParts(parts), source) : chatSummary(w.p, w.key, m, spent, flat ?? parts, source)),
    onStatus,
  );
}

/** Finds an AI that reads pictures: the chosen one, else one whose key is saved. Only Gemini also watches video slides. */
function findEyes(chosen: ProviderInfo, settings: Settings, video = false): Writer | null {
  const order = [...new Set([...(video ? (["gemini"] as const) : []), chosen.id, "gemini" as const, ...PROVIDER_IDS])];
  for (const id of order) {
    const p = PROVIDERS[id];
    const key = settings.keys[id];
    if (p.vision && key) return { p, key, model: settings.models[id] || p.defaultModel };
  }
  return null;
}

const NO_EYES = (p: ProviderInfo) => `${p.short} reads words only. It cannot see pictures. Add a free Gemini key in Settings. Reelbrain uses it to read pictures.`;

/** Pictures the person shared or picked, as one note. */
async function fromPictures(item: Item, chosen: ProviderInfo, settings: Settings, onStatus: Status, spent: Meter): Promise<Summary> {
  const eyes = findEyes(chosen, settings);
  if (!eyes) throw new SummarizeError(NO_EYES(chosen));
  const all = item.pictures ?? [];
  onStatus("Opening the pictures…");
  const parts: Part[] = [];
  const lost: number[] = [];
  for (let i = 0; i < all.length; i++) {
    const data = await readPicture(all[i]).catch(() => "");
    if (!data || partsSize(parts) + data.length > MAX_PARTS) lost.push(i + 1);
    else parts.push({ text: `Picture ${i + 1} of ${all.length}:` }, { mime: "image/jpeg", data });
  }
  if (!parts.length) throw new SummarizeError("The pictures are missing. Share them again.");
  if (item.text?.trim()) parts.push({ text: `Words shared with the pictures:\n${item.text.trim()}` });
  onStatus(`${eyes.p.short} is reading ${all.length === 1 ? "the picture" : `${all.length} pictures`}…`);
  return { ...(await write(eyes, parts, "pictures", onStatus, spent)), missing: lostText(lost, all.length, "pictures") };
}

const lostText = (lost: number[], of: number, what: string) =>
  lost.length ? `${lost.length} of ${of} ${what} did not load: ${lost.join(", ")}.` : undefined;

/** Downloads one slide. Tries twice, because one bad moment should not cost a slide. */
async function fetchSlide(s: Slide): Promise<Part> {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(s.url, { headers: { "User-Agent": UA } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const type = (res.headers.get("content-type") ?? "").split(";")[0].trim();
      const want = s.kind === "video" ? "video/" : "image/";
      return { mime: type.startsWith(want) ? type : s.kind === "video" ? "video/mp4" : "image/jpeg", data: toBase64(await res.arrayBuffer()) };
    } catch (e) {
      if (i >= 1) throw e;
    }
  }
}

/** An Instagram post with slides: pictures, videos, or both. Every slide is read in order. */
async function fromSlides(media: InstagramMedia & { slides: Slide[] }, chosen: ProviderInfo, settings: Settings, onStatus: Status, spent: Meter): Promise<Summary> {
  const { slides } = media;
  const eyes = findEyes(chosen, settings, slides.some((s) => s.kind === "video"));
  const captionOnly = (why: string): Promise<Summary> => {
    const model = settings.models[chosen.id] || chosen.defaultModel;
    const text = `Only the caption and comments of this Instagram post are available.\n\n${igContext(media)}`;
    return write({ p: chosen, key: settings.keys[chosen.id], model }, [{ text }], "caption", onStatus, spent).then((r) => ({ ...r, missing: why }));
  };
  if (!eyes) {
    if (media.caption) return captionOnly(NO_EYES(chosen));
    throw new SummarizeError(NO_EYES(chosen));
  }

  onStatus(slides.length === 1 ? "Downloading the picture…" : `Downloading ${slides.length} slides…`);
  const watches = eyes.p.kind === "gemini";
  const ear = watches ? null : findEar(chosen, settings);
  // Four at a time. Twenty at once chokes a phone connection.
  const got: (Part | null)[] = new Array(slides.length).fill(null);
  let next = 0;
  await Promise.all(
    [0, 1, 2, 3].map(async () => {
      while (next < slides.length) {
        const i = next++;
        try {
          if (slides[i].kind === "picture" || watches) got[i] = await fetchSlide(slides[i]);
          else if (ear) got[i] = { text: `A video. Its spoken words: ${(await transcribeReel(ear, slides[i].url, () => {}, spent)) || "(none)"}` };
        } catch {
          // Counted as missing below.
        }
      }
    }),
  );

  const parts: Part[] = [];
  const lost: number[] = [];
  got.forEach((g, i) => {
    if (!g || partsSize(parts) + partsSize([g]) > MAX_PARTS) lost.push(i + 1);
    else parts.push({ text: `Slide ${i + 1} of ${slides.length}:` }, g);
  });
  const missing = media.partial ? "Instagram showed one picture only. The post may have more slides." : lostText(lost, slides.length, "slides");
  if (!parts.length) {
    if (media.caption) return captionOnly("The slides did not load, so this comes from the caption only. Share the link again to retry.");
    throw new SummarizeError("The slides did not load. Tap Retry.", true);
  }
  const extra = igContext(media);
  if (extra) parts.push({ text: extra });
  onStatus(`${eyes.p.short} is reading ${slides.length === 1 ? "the picture" : `${slides.length} slides`}…`);
  return { ...(await write(eyes, parts, "pictures", onStatus, spent)), missing };
}

/** The Reel's caption and top comments as one block for the model. */
function igContext(media: InstagramMedia): string {
  return contextText({ description: media.caption, comments: media.comments ?? [] }, "caption");
}

// ---------- Gemini: watches the video ----------

async function viaGemini(url: string, settings: Settings, key: string, model: string, onStatus: Status, spent: Meter): Promise<Summary> {
  const p = PROVIDERS.gemini;

  if (detectPlatform(url) === "youtube") {
    const watch = youtubeWatchUrl(url);
    if (!watch) throw new SummarizeError("This YouTube link has no video ID.");
    onStatus("Reading the description and comments…");
    const extra = contextText(await fetchYoutubeContext(new URL(watch).searchParams.get("v") ?? ""));
    const parts: object[] = [{ file_data: { file_uri: watch } }, ...(extra ? [{ text: extra }] : [])];
    onStatus("Sending the video to Gemini…");
    return runWithFallback(p, model, (m) => geminiGenerate(key, m, spent, parts), onStatus);
  }

  onStatus("Fetching the post…");
  const media = await resolveInstagram(url);
  if (media.slides) return fromSlides({ ...media, slides: media.slides }, p, settings, onStatus, spent);

  let parts: object[] | null = null;
  let reason = "";
  if (media.videoUrl) {
    try {
      onStatus("Downloading the Reel…");
      const res = await fetch(media.videoUrl, { headers: { "User-Agent": UA } });
      if (!res.ok) throw new Error(`Instagram video download failed (HTTP ${res.status}). Tap Retry.`);
      const buf = await res.arrayBuffer();
      if (buf.byteLength > MAX_INLINE_BYTES) {
        reason = "This Reel is too long for the free tier (over 18 MB).";
      } else {
        parts = [{ inline_data: { mime_type: "video/mp4", data: toBase64(buf) } }];
        const extra = igContext(media);
        if (extra) parts.push({ text: extra });
      }
    } catch (e) {
      reason = e instanceof Error ? e.message : "The Reel download failed.";
    }
  }

  if (parts) {
    onStatus("Sending the Reel to Gemini…");
    const input = parts;
    return runWithFallback(p, model, (m) => geminiGenerate(key, m, spent, input), onStatus);
  }
  if (media.caption) {
    onStatus("Using the caption…");
    const text = `Only the caption and comments of this Instagram post are available.\n\n${igContext(media)}`;
    return runWithFallback(p, model, (m) => geminiGenerate(key, m, spent, [{ text }], "caption"), onStatus);
  }
  throw new SummarizeError(reason || NO_MEDIA);
}

// ---------- Text providers: read captions and audio ----------

/** A service that turns a video into text. model is set when Gemini does the job. */
type Ear = { p: ProviderInfo; key: string; model?: string; maxBytes: number };

/** Finds a service that hears video. Speech-to-text first, then Gemini, which also sees the picture. */
function findEar(chosen: ProviderInfo, settings: Settings): Ear | null {
  const order = [chosen.id, ...PROVIDER_IDS.filter((id) => id !== chosen.id)];
  for (const id of order) {
    const p = PROVIDERS[id];
    const key = settings.keys[id];
    if (p.transcribeModel && key) return { p, key, maxBytes: MAX_AUDIO_BYTES };
  }
  const gKey = settings.keys.gemini;
  if (gKey)
    return {
      p: PROVIDERS.gemini,
      key: gKey,
      model: settings.models.gemini || PROVIDERS.gemini.defaultModel,
      maxBytes: MAX_VIDEO_BYTES,
    };
  return null;
}

const NO_EAR = (p: ProviderInfo) =>
  `${p.short} reads text only. It cannot hear video. Add a free Gemini key in Settings. Reelbrain uses it to listen, then ${p.short} writes the notes.`;

/** Turns a stored video into text with the given ear. */
async function listen(ear: Ear, uri: string, name: string, mime: string, onStatus: Status, spent: Meter): Promise<string> {
  if (!ear.model) return transcribeAudio(ear.p, ear.key, spent, uri, name, mime);

  const size = await videoSize(uri);
  let part: object;
  if (size <= MAX_INLINE_BYTES) {
    part = { inline_data: { mime_type: mime, data: await readVideoBase64(uri) } };
  } else {
    onStatus("Uploading the video to Gemini…");
    const up = await geminiUploadFile(ear.key, await readVideo(uri), mime, name);
    part = { file_data: { mime_type: up.mimeType, file_uri: up.uri } };
  }
  onStatus("Gemini is listening…");
  return geminiWatch(ear.key, ear.model, spent, part);
}

async function viaText(
  p: ProviderInfo,
  settings: Settings,
  url: string,
  key: string,
  model: string,
  onStatus: Status,
  spent: Meter,
): Promise<Summary> {
  if (Platform.OS === "web") throw new SummarizeError(`${p.short} works in the phone app only. Use Gemini in the browser.`);

  if (detectPlatform(url) === "youtube") {
    const watch = youtubeWatchUrl(url);
    const id = watch ? new URL(watch).searchParams.get("v") : null;
    if (!id) throw new SummarizeError("This YouTube link has no video ID.");

    onStatus("Getting the captions and comments…");
    const extraP = fetchYoutubeContext(id);
    let t: Awaited<ReturnType<typeof fetchYoutubeTranscript>>;
    try {
      t = await withRetry(
        () => fetchYoutubeTranscript(id),
        (n, of) => onStatus(`YouTube is busy. Retry ${n} of ${of}…`),
      );
    } catch (e) {
      // Captions failed. Gemini watches YouTube links itself, so use it when a key is saved.
      const gKey = settings.keys.gemini;
      const why = e instanceof Error ? e.message : "Captions failed.";
      if (!gKey) throw new SummarizeError(`${why} Add a free Gemini key in Settings. Reelbrain uses it for YouTube when captions fail.`);
      onStatus("No captions. Gemini is watching the video…");
      return viaGemini(url, settings, gKey, settings.models.gemini || PROVIDERS.gemini.defaultModel, onStatus, spent);
    }
    let content = [
      t.title ? `Video title: ${t.title}` : "",
      t.author ? `Channel: ${t.author}` : "",
      "",
      "Transcript:",
      t.text,
      t.truncated ? "(The transcript was cut short.)" : "",
    ]
      .filter((line, i) => line || i === 2)
      .join("\n");
    const extra = contextText(await extraP);
    if (extra) content += `\n\n${extra}`;
    onStatus(`Summarizing with ${p.short}…`);
    return runWithFallback(p, model, (m) => chatSummary(p, key, m, spent, content), onStatus);
  }

  onStatus("Fetching the post…");
  const media = await resolveInstagram(url);
  if (media.slides) return fromSlides({ ...media, slides: media.slides }, p, settings, onStatus, spent);
  const ear = findEar(p, settings);

  let words = "";
  let reason = "";
  if (media.videoUrl && ear) {
    try {
      words = await transcribeReel(ear, media.videoUrl, onStatus, spent);
    } catch (e) {
      if (e instanceof SkipMedia) reason = e.message;
      else throw e;
    }
  } else if (media.videoUrl && !ear) {
    reason = NO_EAR(p);
  }
  words = words.trim();

  if (words.length >= 25) {
    const extra = igContext(media);
    const content = ["Spoken audio transcript:", words, ...(extra ? ["", extra] : [])].join("\n");
    onStatus(`Summarizing with ${p.short}…`);
    return runWithFallback(p, model, (m) => chatSummary(p, key, m, spent, content), onStatus);
  }
  if (media.caption) {
    onStatus("No speech found. Using the caption…");
    const content = `Only the caption and comments of this Instagram post are available.\n\n${igContext(media)}`;
    return runWithFallback(p, model, (m) => chatSummary(p, key, m, spent, content, "caption"), onStatus);
  }
  throw new SummarizeError(reason || "No speech or caption found in this Reel. Try Gemini. It watches the video.");
}

async function transcribeReel(ear: Ear, videoUrl: string, onStatus: Status, spent: Meter): Promise<string> {
  // Loaded here so the web build never touches the native file system.
  const fs = await import("expo-file-system");
  const dest = new fs.File(fs.Paths.cache, `reel-${Date.now()}.mp4`);

  onStatus("Downloading the Reel…");
  let file: InstanceType<typeof fs.File>;
  try {
    file = await fs.File.downloadFileAsync(videoUrl, dest, { headers: { "User-Agent": UA }, idempotent: true });
  } catch {
    throw new SkipMedia("Instagram video download failed. Tap Retry.");
  }

  try {
    if (file.size > ear.maxBytes)
      throw new SkipMedia(`This Reel is over the ${Math.round(ear.maxBytes / 1048576)} MB limit of ${ear.p.short}.`);
    onStatus("Transcribing the audio…");
    return await withRetry(
      () => listen(ear, file.uri, "reel.mp4", "video/mp4", onStatus, spent),
      (n, of, e) => onStatus(`${ear.p.short} is busy (${describeFailure(e)}). Retry ${n} of ${of}…`),
    );
  } catch (e) {
    if (e instanceof ApiError || isNetworkError(e)) throw busyError(ear.p, e);
    throw e;
  } finally {
    try {
      file.delete();
    } catch {
      // The cache is cleared by Android anyway.
    }
  }
}

function busyError(p: ProviderInfo, e: unknown): SummarizeError {
  if (isNetworkError(e)) return new SummarizeError(OFFLINE_MESSAGE, true);
  return new SummarizeError(
    `${p.short} is overloaded (${describeFailure(e)}). Tap Retry later, or switch provider in Settings.`,
    true,
  );
}

// ---------- A video file the person shared or picked ----------

async function geminiFromFile(v: LocalVideo, key: string, model: string, onStatus: Status, spent: Meter): Promise<Summary> {
  const p = PROVIDERS.gemini;
  if (v.size > MAX_VIDEO_BYTES) throw new SummarizeError("This video is over 100 MB. Trim it, then share it again.");

  onStatus("Reading the video…");
  const size = await videoSize(v.uri);
  if (size === 0) throw new SummarizeError("The video file is empty or missing. Share it again.");

  let part: object;
  if (size <= MAX_INLINE_BYTES) {
    const data = await readVideoBase64(v.uri);
    if (!data) throw new SummarizeError("Could not read the video file. Share it again.");
    part = { inline_data: { mime_type: v.mime, data } };
  } else {
    const bytes = await readVideo(v.uri);
    if (bytes.byteLength === 0) throw new SummarizeError("Could not read the video file. Share it again.");
    onStatus("Uploading the video to Gemini…");
    try {
      const up = await withRetry(
        () => geminiUploadFile(key, bytes, v.mime, v.name),
        (n, of, e) => onStatus(`Gemini is busy (${describeFailure(e)}). Retry ${n} of ${of}…`),
      );
      part = { file_data: { mime_type: up.mimeType, file_uri: up.uri } };
    } catch (e) {
      if (e instanceof ApiError || isNetworkError(e)) throw busyError(p, e);
      throw e;
    }
  }

  onStatus("Gemini is watching the video…");
  return runWithFallback(p, model, (m) => geminiGenerate(key, m, spent, [part]), onStatus);
}

async function textFromFile(
  p: ProviderInfo,
  settings: Settings,
  v: LocalVideo,
  key: string,
  model: string,
  onStatus: Status,
  spent: Meter,
): Promise<Summary> {
  if (Platform.OS === "web") throw new SummarizeError(`${p.short} works in the phone app only. Use Gemini in the browser.`);
  const ear = findEar(p, settings);
  if (!ear) throw new SummarizeError(NO_EAR(p));
  if (v.size > ear.maxBytes)
    throw new SummarizeError(`This video is over the ${Math.round(ear.maxBytes / 1048576)} MB limit of ${ear.p.short}.`);

  onStatus("Transcribing the audio…");
  let words: string;
  try {
    words = await withRetry(
      () => listen(ear, v.uri, v.name, v.mime, onStatus, spent),
      (n, of, e) => onStatus(`${ear.p.short} is busy (${describeFailure(e)}). Retry ${n} of ${of}…`),
    );
  } catch (e) {
    if (e instanceof ApiError || isNetworkError(e)) throw busyError(ear.p, e);
    throw e;
  }
  words = words.trim();
  if (words.length < 25) throw new SummarizeError("No speech found in this video. Use Gemini. It watches the video.");

  onStatus(`Summarizing with ${p.short}…`);
  const content = `Video file: ${v.name}\n\nSpoken audio transcript:\n${words}`;
  return runWithFallback(p, model, (m) => chatSummary(p, key, m, spent, content), onStatus);
}

export { discardVideo };
