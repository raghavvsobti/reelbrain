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

export type Slide = { kind: "picture" | "video"; url: string };

/** A Reel has a videoUrl. A post with pictures has slides, in order. */
export type InstagramMedia = { videoUrl?: string; slides?: Slide[]; caption?: string; comments?: PostComment[]; /** Slides may be missing. */ partial?: boolean };

/** Every picture and video of a post, in order. Reads both shapes Instagram uses. */
export function slidesOf(media: any): Slide[] {
  const kids: any[] = media?.carousel_media?.length ? media.carousel_media : (media?.edge_sidecar_to_children?.edges?.map((e: any) => e.node) ?? [media]);
  return kids.map(slideOf).filter((x): x is Slide => !!x);
}

function slideOf(n: any): Slide | null {
  // The smallest video is plenty for an AI and stays under the size limit.
  const video = [...(n?.video_versions ?? [])].filter((v) => v?.url).sort((a, b) => (a.width ?? 0) - (b.width ?? 0))[0]?.url ?? n?.video_url;
  if (video) return { kind: "video", url: video };
  // Small print needs about 1000 pixels. More only costs time.
  const sizes = [...(n?.image_versions2?.candidates ?? [])].filter((v) => v?.url).sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
  const picture = (sizes.find((v) => (v.width ?? 0) >= 1000) ?? sizes[sizes.length - 1])?.url ?? n?.display_url;
  return picture ? { kind: "picture", url: picture } : null;
}

/** One video alone is a Reel. Anything else is a set of slides. */
function shape(slides: Slide[]): Pick<InstagramMedia, "videoUrl" | "slides"> {
  if (!slides.length) return {};
  return slides.length === 1 && slides[0].kind === "video" ? { videoUrl: slides[0].url } : { slides };
}

/** Finds the video URL and caption for a Reel. Downloading is left to the caller. */
export async function resolveInstagram(url: string): Promise<InstagramMedia> {
  if (RNPlatform.OS === "web")
    throw new SummarizeError("Instagram links work in the phone app only. Browsers block them.");
  const isPost = /instagram\.com\/(?:[\w.]+\/)?(?:share\/)?p\//i.test(url);
  const code = /\/share\//i.test(url) ? await followShare(url) : instagramShortcode(url);
  if (!code) throw new SummarizeError("This Instagram link has no post ID.");

  let videoUrl: string | undefined;
  let slides: Slide[] | undefined;
  let cover: string | undefined;
  let caption: string | undefined;
  let comments: PostComment[] = [];
  const notes: string[] = [];
  let loggedIn = false;

  // 0. Open the Reel in the app's own browser view. It uses the user's Instagram login when there is one.
  if (hasInstagramWebView()) {
    try {
      const seen = await fetchReelInWebView(code, shortcodeToMediaId(code), isPost);
      loggedIn = !!seen.loggedIn;
      const found = seen.media ? shape(slidesOf(seen.media)) : {};
      if (found.slides || found.videoUrl) return { ...found, caption: seen.caption, comments: seen.comments };
      cover = seen.cover;
      if (seen.videoUrl) return { videoUrl: seen.videoUrl, caption: seen.caption, comments: seen.comments };
      caption = seen.caption;
      comments = seen.comments ?? [];
      notes.push(seen.loginWall ? "login needed" : "nothing found in the page");
    } catch (e) {
      notes.push(e instanceof Error ? e.message : "in-app view failed");
    }
  }

  // 1. The same public query instagram.com runs for logged-out visitors.
  try {
    const media = await instagramGraphql(code);
    videoUrl = media.videoUrl;
    slides = media.slides;
    caption = caption ?? media.caption;
    if (media.comments?.length) comments = media.comments;
  } catch (e) {
    notes.push(e instanceof Error ? e.message : "graphql failed");
  }

  // 2. Fallback: the public embed page.
  const pages = videoUrl || slides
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

  if (slides) return { slides, caption, comments };
  // Better one slide with a warning than nothing.
  if (!videoUrl && isPost && loggedIn && cover) return { slides: [{ kind: "picture", url: cover }], caption, comments, partial: true };
  if (!videoUrl && !loggedIn)
    throw new SummarizeError("Instagram wants a login for this post. Open Settings and tap Log in to Instagram. Then tap Retry.");
  if (!videoUrl && !caption && notes.length)
    throw new SummarizeError(`Instagram blocked this post (${notes.join("; ")}). Tap Retry in a minute.`);
  return { videoUrl, caption, comments };
}

/** Links from "Copy link" can hold a stand-in code. Instagram sends the phone on to the real address. */
async function followShare(url: string): Promise<string | null> {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html" } });
  const real = res.url && !/\/share\//i.test(res.url) ? decodeURIComponent(res.url) : (await res.text()).match(/<(?:meta[^>]+og:url|link[^>]+canonical)[^>]+(?:content|href)="([^"]+)"/i)?.[1];
  return real && !/\/share\//i.test(real) ? instagramShortcode(real) : null;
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
  return { ...shape(slidesOf(media)), caption, comments };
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
