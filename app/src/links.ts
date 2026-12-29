export type Platform = "youtube" | "instagram" | "other";

export function extractUrl(text: string | null | undefined): string | null {
  if (!text) return null;
  const match = text.match(/https?:\/\/[^\s<>"']+/i);
  return match ? match[0].replace(/[),.]+$/, "") : null;
}

export function detectPlatform(url: string): Platform {
  const host = safeHost(url);
  if (!host) return "other";
  if (host.endsWith("youtube.com") || host === "youtu.be") return "youtube";
  if (host.endsWith("instagram.com")) return "instagram";
  return "other";
}

function safeHost(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\.|^m\./, "").toLowerCase();
  } catch {
    return null;
  }
}

/** Turns any YouTube link (Shorts, youtu.be, live, watch) into a canonical watch URL. */
export function youtubeWatchUrl(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\.|^m\./, "");
    let id: string | null = null;
    if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
    else if (u.searchParams.get("v")) id = u.searchParams.get("v");
    else {
      const m = u.pathname.match(/\/(shorts|live|embed)\/([\w-]{6,})/);
      if (m) id = m[2];
    }
    return id ? `https://www.youtube.com/watch?v=${id}` : null;
  } catch {
    return null;
  }
}

/** Shortcode from /reel/X, /reels/X, /p/X or /tv/X. Null for /share/ links: those hold a stand-in code. */
export function instagramShortcode(url: string): string | null {
  const m = url.match(/instagram\.com\/(?:(?!share\/)[\w.]+\/)?(?:reels?|p|tv)\/([\w-]+)/i);
  return m ? m[1] : null;
}
