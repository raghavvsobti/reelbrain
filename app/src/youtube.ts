import { Platform } from "react-native";
import { SummarizeError, failFromResponse } from "./retry";

// Reads a video's captions the way the YouTube Android app does. The phone
// sends the request from its own connection, so no server or login is needed.

const CLIENT_VERSION = "20.10.38";
const UA = `com.google.android.youtube/${CLIENT_VERSION} (Linux; U; Android 14) gzip`;
export const MAX_TRANSCRIPT_CHARS = 24000;

type Track = { baseUrl: string; languageCode?: string; kind?: string };

export type Transcript = { title?: string; author?: string; text: string; truncated: boolean };

export async function fetchYoutubeTranscript(videoId: string): Promise<Transcript> {
  if (Platform.OS === "web")
    throw new SummarizeError("Groq reads YouTube captions in the phone app only. Browsers block it.");

  const res = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": UA,
      "X-YouTube-Client-Name": "3",
      "X-YouTube-Client-Version": CLIENT_VERSION,
    },
    body: JSON.stringify({
      context: {
        client: { clientName: "ANDROID", clientVersion: CLIENT_VERSION, androidSdkVersion: 34, hl: "en", gl: "US" },
      },
      videoId,
      contentCheckOk: true,
      racyCheckOk: true,
    }),
  });
  if (!res.ok) return failFromResponse("YouTube", res);

  const data = await res.json();
  const status: string | undefined = data?.playabilityStatus?.status;
  if (status && status !== "OK")
    throw new SummarizeError(`YouTube says: ${data.playabilityStatus.reason ?? status}.`);

  const tracks: Track[] = data?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
  if (!tracks.length)
    throw new SummarizeError("This video has no captions. Switch to Gemini in Settings. It watches the video itself.");

  const track = [...tracks].sort((a, b) => score(b) - score(a))[0];
  const url = track.baseUrl + (track.baseUrl.includes("?") ? "&" : "?") + "fmt=json3";
  const capRes = await fetch(url, { headers: { "User-Agent": UA } });
  if (!capRes.ok) return failFromResponse("YouTube captions", capRes);

  const body = await capRes.text();
  if (!body) throw new SummarizeError("YouTube returned empty captions. Tap Retry, or use Gemini.");
  const json = JSON.parse(body);
  const lines: string[] = [];
  for (const ev of json?.events ?? []) {
    if (!ev.segs) continue;
    const line = ev.segs.map((s: { utf8?: string }) => s.utf8 ?? "").join("").replace(/\s+/g, " ").trim();
    if (line) lines.push(line);
  }
  const full = lines.join(" ").trim();
  if (!full) throw new SummarizeError("The captions were empty. Use Gemini for this video.");

  return {
    title: data?.videoDetails?.title,
    author: data?.videoDetails?.author,
    text: full.slice(0, MAX_TRANSCRIPT_CHARS),
    truncated: full.length > MAX_TRANSCRIPT_CHARS,
  };
}

/** English first, written captions before auto-generated ones. */
function score(t: Track): number {
  const en = t.languageCode?.toLowerCase().startsWith("en") ? 2 : 0;
  const manual = t.kind === "asr" ? 0 : 1;
  return en * 2 + manual;
}
