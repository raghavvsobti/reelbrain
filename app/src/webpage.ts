import { Platform } from "react-native";
import { UA } from "./instagram";
import { SummarizeError, isNetworkError } from "./retry";

// Posts and articles on other sites: LinkedIn, X, blogs, news.

export type WebPage = { title: string; text: string };

const MAX_TEXT = 24_000;
const HIDDEN = "This page hides its text from apps. Take a screenshot of the post and share that to Reelbrain.";

const ENTITIES: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", ndash: "-", mdash: "-", hellip: "...", rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"' };

function decode(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => char(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => char(Number(n)))
    .replace(/&([a-z]+);/gi, (all, n) => ENTITIES[n.toLowerCase()] ?? all);
}
const char = (n: number) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "");

function meta(html: string, name: string): string {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (!new RegExp(`(?:property|name)\\s*=\\s*["']${name}["']`, "i").test(tag)) continue;
    const m = tag.match(/content\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    if (m) return decode(m[1] ?? m[2] ?? "").trim();
  }
  return "";
}

/** The readable words of a page: the article when it has one, else the body. */
export function pageText(html: string): WebPage {
  const title = meta(html, "og:title") || decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").trim();
  const clean = html.replace(/<!--[\s\S]*?-->/g, " ").replace(/<(script|style|noscript|svg|nav|header|footer|aside|form|iframe|template)\b[\s\S]*?<\/\1\s*>/gi, " ");
  const main = [clean.match(/<article\b[\s\S]*?<\/article>/i)?.[0], clean.match(/<main\b[\s\S]*?<\/main>/i)?.[0], clean.match(/<body\b[\s\S]*<\/body>/i)?.[0]];
  const words = (s = "") =>
    decode(s.replace(/<(?:br|\/p|\/div|\/li|\/h[1-6]|\/tr)\b[^>]*>/gi, "\n").replace(/<li\b[^>]*>/gi, "- ").replace(/<[^>]+>/g, " "))
      .replace(/[^\S\n]+/g, " ")
      .replace(/ ?\n[ \n]*/g, "\n")
      .trim();
  const texts = main.map(words);
  const body = texts.find((x) => x.length >= 400) ?? texts.sort((a, b) => b.length - a.length)[0] ?? "";
  const about = meta(html, "og:description") || meta(html, "description");
  return { title, text: [body.includes(about.slice(0, 80)) ? "" : about, body].filter(Boolean).join("\n\n").slice(0, MAX_TEXT) };
}

/** Reads a page from the phone's own connection. */
export async function readWebPage(url: string): Promise<WebPage> {
  if (Platform.OS === "web") throw new SummarizeError("This link works in the phone app only. Browsers block it.");
  const get = async (address: string) => {
    try {
      return await fetch(address, { headers: { "User-Agent": UA, Accept: "text/html,application/json;q=0.9,*/*;q=0.5", "Accept-Language": "en" } });
    } catch (e) {
      if (isNetworkError(e)) throw e;
      throw new SummarizeError(HIDDEN);
    }
  };

  // X shows its posts to scripts only, but has a public address made for quoting them.
  if (/^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/\w+\/status\/\d+/i.test(url)) {
    const res = await get(`https://publish.twitter.com/oembed?omit_script=1&url=${encodeURIComponent(url.replace(/\/\/(?:www\.|mobile\.)?x\.com/i, "//twitter.com"))}`);
    const post = res.ok ? await res.json().catch(() => null) : null;
    const text = pageText(`<body>${post?.html ?? ""}</body>`).text;
    if (text.length < 20) throw new SummarizeError(HIDDEN);
    return { title: post?.author_name ? `Post by ${post.author_name}` : "", text };
  }

  const res = await get(url);
  if (!res.ok) throw new SummarizeError(res.status === 404 ? "This page does not exist." : HIDDEN);
  if (!/html|text\/plain/i.test(res.headers.get("content-type") ?? "html")) throw new SummarizeError("This link is a file, not a page. Share a screenshot of it.");
  const page = pageText((await res.text()).slice(0, 3_000_000));
  if (page.text.length < 200) throw new SummarizeError(HIDDEN);
  return page;
}
