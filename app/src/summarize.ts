import { Platform as RNPlatform } from "react-native";
import { detectPlatform, instagramShortcode, youtubeWatchUrl } from "./links";
import type { Summary } from "./types";

const API = "https://generativelanguage.googleapis.com/v1beta/models";
const MAX_INLINE_BYTES = 18 * 1024 * 1024;

const PROMPT = `You turn short videos into study notes.
Watch or read the content and return JSON with:
- title: a clear title, max 8 words
- summary: 2 to 4 sentences on what the video teaches
- keyPoints: 3 to 8 specific points, each one sentence, with numbers, names and steps kept
- actionItems: 0 to 5 things the viewer should do, each starting with a verb
- tags: 1 to 4 lowercase topic tags
Write in English. Use plain words. If the content has no real lesson, say so in the summary.`;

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

export class SummarizeError extends Error {}

export async function summarizeLink(
  url: string,
  apiKey: string,
  model: string,
): Promise<Summary> {
  if (!apiKey) throw new SummarizeError("Add your free Gemini key in Settings first.");
  const platform = detectPlatform(url);

  if (platform === "youtube") {
    const watch = youtubeWatchUrl(url);
    if (!watch) throw new SummarizeError("This YouTube link has no video ID.");
    return generate(apiKey, model, [{ file_data: { file_uri: watch } }]);
  }

  if (platform === "instagram") {
    const media = await fetchInstagram(url);
    if (media.videoBase64) {
      const parts: object[] = [
        { inline_data: { mime_type: "video/mp4", data: media.videoBase64 } },
      ];
      if (media.caption) parts.push({ text: `Post caption: ${media.caption}` });
      return generate(apiKey, model, parts);
    }
    if (media.caption) {
      const result = await generate(apiKey, model, [
        { text: `Only the caption of this Instagram post is available:\n${media.caption}` },
      ]);
      return { ...result, source: "caption" };
    }
    throw new SummarizeError(
      "Instagram blocked this post. It may be private, or Instagram asked for a login.",
    );
  }

  throw new SummarizeError("Only YouTube and Instagram links work for now.");
}

async function generate(apiKey: string, model: string, parts: object[]): Promise<Summary> {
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

  if (!res.ok) {
    const body = await res.text();
    if (res.status === 429) throw new SummarizeError("Free limit hit. Try again in a minute.");
    if (res.status === 400 && /API key/i.test(body))
      throw new SummarizeError("Your Gemini key is wrong. Check Settings.");
    if (res.status === 404) throw new SummarizeError(`Model "${model}" not found. Check Settings.`);
    throw new SummarizeError(`Gemini error ${res.status}: ${shortError(body)}`);
  }

  const data = await res.json();
  const text: string | undefined = data?.candidates?.[0]?.content?.parts
    ?.map((p: { text?: string }) => p.text ?? "")
    .join("");
  if (!text) {
    const reason = data?.promptFeedback?.blockReason ?? data?.candidates?.[0]?.finishReason;
    throw new SummarizeError(`Gemini returned nothing${reason ? ` (${reason})` : ""}.`);
  }
  const parsed = JSON.parse(text);
  return {
    title: String(parsed.title ?? "Untitled"),
    summary: String(parsed.summary ?? ""),
    keyPoints: arr(parsed.keyPoints),
    actionItems: arr(parsed.actionItems),
    tags: arr(parsed.tags),
    source: "video",
  };
}

function arr(v: unknown): string[] {
  return Array.isArray(v) ? v.map(String).filter(Boolean) : [];
}

function shortError(body: string): string {
  try {
    return JSON.parse(body)?.error?.message ?? body.slice(0, 160);
  } catch {
    return body.slice(0, 160);
  }
}

// ---------- Instagram ----------
// The phone fetches the public embed page from its own connection, which
// Instagram blocks far less often than a server. No login, no third party.

const UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";

async function fetchInstagram(url: string): Promise<{ videoBase64?: string; caption?: string }> {
  if (RNPlatform.OS === "web")
    throw new SummarizeError("Instagram links work in the phone app only. Browsers block them.");
  const code = instagramShortcode(url);
  if (!code) throw new SummarizeError("This Instagram link has no post ID.");

  let videoUrl: string | undefined;
  let caption: string | undefined;
  const notes: string[] = [];

  // 1. The same public query instagram.com runs for logged-out visitors.
  try {
    const media = await instagramGraphql(code);
    videoUrl = media.videoUrl;
    caption = media.caption;
  } catch (e) {
    notes.push(e instanceof Error ? e.message : "graphql failed");
  }

  // 2. Fallback: the public embed page.
  const pages = videoUrl
    ? []
    : [`https://www.instagram.com/reel/${code}/embed/captioned/`, `https://www.instagram.com/p/${code}/`];

  for (const page of pages) {
    try {
      const res = await fetch(page, { headers: { "User-Agent": UA, Accept: "text/html" } });
      if (!res.ok) continue;
      const html = await res.text();
      videoUrl ??= findVideoUrl(html);
      caption ??= findCaption(html);
      if (videoUrl) break;
    } catch {
      // try the next page
    }
  }

  if (!videoUrl) {
    if (!caption && notes.length)
      throw new SummarizeError(`Instagram blocked this post (${notes.join("; ")}). Tap Retry in a minute.`);
    return { caption };
  }
  const video = await fetch(videoUrl, { headers: { "User-Agent": UA } });
  if (!video.ok) {
    if (caption) return { caption };
    throw new SummarizeError(`Instagram video download failed (HTTP ${video.status}). Tap Retry.`);
  }
  const buf = await video.arrayBuffer();
  if (buf.byteLength > MAX_INLINE_BYTES) {
    if (caption) return { caption };
    throw new SummarizeError("This Reel is too long for the free tier (over 18 MB).");
  }
  return { videoBase64: toBase64(buf), caption };
}

const IG_APP_ID = "936619743392459";
const IG_DOC_ID = "27130156389949648";
const IG_QUERY = "PolarisLoggedOutDesktopWWWPostRootContentQuery";
const SHORTCODE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** Shortcode to numeric media ID. Private-post codes carry 28 extra chars. */
export function shortcodeToMediaId(code: string): string {
  const core = code.length > 28 ? code.slice(0, -28) : code;
  let id = BigInt(0);
  for (const ch of core) id = id * BigInt(64) + BigInt(SHORTCODE_CHARS.indexOf(ch));
  return id.toString();
}

type IgVersion = { url: string; width?: number; height?: number };

async function instagramGraphql(code: string): Promise<{ videoUrl?: string; caption?: string }> {
  const mediaId = shortcodeToMediaId(code);
  const apiHeaders = {
    "User-Agent": UA,
    "X-IG-App-ID": IG_APP_ID,
    "X-ASBD-ID": "359341",
    "X-IG-WWW-Claim": "0",
    Origin: "https://www.instagram.com",
    Accept: "*/*",
  };

  // The home page sets cookies (kept by the app's cookie jar) and holds the LSD token.
  const home = await fetch("https://www.instagram.com/", { headers: { "User-Agent": UA } });
  const html = await home.text();
  const lsd =
    html.match(/"LSD",\[\],\{"token":"([^"]+)"/)?.[1] ??
    html.match(/<script[^>]*id="__eqmc"[^>]*>\s*\{[^<]*?"l":"([^"]+)"/)?.[1];
  if (!lsd) throw new Error(`no token, home ${home.status}`);
  const csrf = (home.headers.get("set-cookie") ?? "").match(/csrftoken=([^;,\s]+)/)?.[1];

  await fetch(
    `https://www.instagram.com/api/v1/web/get_ruling_for_content/?content_type=MEDIA&target_id=${mediaId}`,
    { headers: apiHeaders },
  ).catch(() => undefined);

  const body = new URLSearchParams({
    lsd,
    fb_api_caller_class: "RelayModern",
    fb_api_req_friendly_name: IG_QUERY,
    server_timestamps: "true",
    variables: JSON.stringify({ media_id: mediaId }),
    doc_id: IG_DOC_ID,
  }).toString();

  const res = await fetch("https://www.instagram.com/api/graphql", {
    method: "POST",
    headers: {
      ...apiHeaders,
      "Content-Type": "application/x-www-form-urlencoded",
      "X-FB-Friendly-Name": IG_QUERY,
      "X-FB-LSD": lsd,
      "X-Requested-With": "XMLHttpRequest",
      Referer: `https://www.instagram.com/reel/${code}/`,
      ...(csrf ? { "X-CSRFToken": csrf } : {}),
    },
    body,
  });
  if (!res.ok) throw new Error(`query HTTP ${res.status}`);
  const json = await res.json().catch(() => null);
  const media = json?.data?.xig_polaris_media?.if_not_gated_logged_out;
  if (!media) throw new Error("empty response, post may be private");

  // Carousel posts keep videos in their children.
  const node =
    media.video_versions?.length
      ? media
      : (media.carousel_media ?? []).find((m: { video_versions?: IgVersion[] }) => m.video_versions?.length);
  const versions: IgVersion[] = node?.video_versions ?? [];
  // Smallest file is plenty for Gemini and stays under the inline limit.
  const pick = [...versions].sort((a, b) => (a.width ?? 0) - (b.width ?? 0))[0];
  const caption: string | undefined = media.caption?.text || undefined;
  return { videoUrl: pick?.url, caption };
}

function findVideoUrl(html: string): string | undefined {
  const patterns = [
    /"video_url"\s*:\s*"([^"]+)"/,
    /\\"video_url\\"\s*:\s*\\"([^"\\]+(?:\\\\\/[^"\\]+)*)\\"/,
    /<meta[^>]+property="og:video(?::secure_url)?"[^>]+content="([^"]+)"/,
    /<video[^>]+src="([^"]+)"/,
  ];
  for (const p of patterns) {
    const m = html.match(p);
    if (m) return unescapeUrl(m[1]);
  }
  return undefined;
}

function findCaption(html: string): string | undefined {
  const m =
    html.match(/<div class="Caption"[^>]*>([\s\S]*?)<div class="CaptionComments"/) ??
    html.match(/<meta[^>]+property="og:description"[^>]+content="([^"]*)"/) ??
    html.match(/<meta[^>]+name="description"[^>]+content="([^"]*)"/);
  if (!m) return undefined;
  const text = decodeEntities(m[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  return text.length > 20 ? text : undefined;
}

function unescapeUrl(s: string): string {
  return decodeEntities(
    s
      .replace(/\\\\\//g, "/")
      .replace(/\\\//g, "/")
      .replace(/\\u0026/g, "&")
      .replace(/\\u0025/g, "%"),
  );
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
  }
  return btoa(binary);
}
