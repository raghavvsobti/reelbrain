import { Platform as RNPlatform } from "react-native";
import type { PostComment } from "./context";
import { fetchReelInWebView, hasInstagramWebView } from "./igBridge";
import { instagramShortcode } from "./links";
import { SummarizeError } from "./retry";

// ---------- Instagram ----------
// The phone fetches the public embed page from its own connection, which
// Instagram blocks far less often than a server. No login, no third party.

export const UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";

export type InstagramMedia = { videoUrl?: string; caption?: string; comments?: PostComment[] };

/** Finds the video URL and caption for a Reel. Downloading is left to the caller. */
export async function resolveInstagram(url: string): Promise<InstagramMedia> {
  if (RNPlatform.OS === "web")
    throw new SummarizeError("Instagram links work in the phone app only. Browsers block them.");
  const code = instagramShortcode(url);
  if (!code) throw new SummarizeError("This Instagram link has no post ID.");

  let videoUrl: string | undefined;
  let caption: string | undefined;
  let comments: PostComment[] = [];
  const notes: string[] = [];
  let loggedIn = false;

  // 0. Open the Reel in the app's own browser view. It uses the user's Instagram login when there is one.
  if (hasInstagramWebView()) {
    try {
      const seen = await fetchReelInWebView(code, shortcodeToMediaId(code));
      loggedIn = !!seen.loggedIn;
      if (seen.videoUrl) return { videoUrl: seen.videoUrl, caption: seen.caption, comments: seen.comments };
      caption = seen.caption;
      comments = seen.comments ?? [];
      notes.push(seen.loginWall ? "login needed" : "no video found in the page");
    } catch (e) {
      notes.push(e instanceof Error ? e.message : "in-app view failed");
    }
  }

  // 1. The same public query instagram.com runs for logged-out visitors.
  try {
    const media = await instagramGraphql(code);
    videoUrl = media.videoUrl;
    caption = caption ?? media.caption;
    if (media.comments?.length) comments = media.comments;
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

  if (!videoUrl && !loggedIn)
    throw new SummarizeError("Instagram wants a login for this Reel. Open Settings and tap Log in to Instagram. Then tap Retry.");
  if (!videoUrl && !caption && notes.length)
    throw new SummarizeError(`Instagram blocked this post (${notes.join("; ")}). Tap Retry in a minute.`);
  return { videoUrl, caption, comments };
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

async function instagramGraphql(code: string): Promise<InstagramMedia> {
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
  // Logged-out answers sometimes carry a few preview comments.
  const raw: any[] = media.preview_comments ?? media.comments ?? media.edge_media_to_parent_comment?.edges?.map((e: any) => e.node) ?? [];
  const owner = media.owner?.username ?? media.user?.username;
  const comments: PostComment[] = raw
    .filter((c) => c?.text)
    .map((c) => ({
      text: String(c.text),
      likes: Number(c.comment_like_count ?? c.edge_liked_by?.count ?? 0),
      byCreator: !!owner && (c.user?.username ?? c.owner?.username) === owner,
    }));
  return { videoUrl: pick?.url, caption, comments };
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

export function toBase64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (!bytes.length) throw new Error("No video data to encode.");
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
  }
  return btoa(binary);
}
