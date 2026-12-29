import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { WebView } from "react-native-webview";
import {
  IG_MUTE_SCRIPT,
  IG_WEBVIEW_UA,
  reelFinderScript,
  setInstagramHandler,
  type WebViewReel,
} from "../igBridge";

type Job = { id: number; code: string; mediaId: string; post: boolean; resolve: (r: WebViewReel) => void };

const TIMEOUT_MS = 35_000;

/** A hidden browser that opens one Reel or post at a time and reports its video or slides. */
export function InstagramFetcher() {
  const queue = useRef<Job[]>([]);
  const nextId = useRef(1);
  const [job, setJob] = useState<Job | null>(null);
  const current = useRef<Job | null>(null);

  const advance = useCallback(() => {
    const next = queue.current.shift() ?? null;
    current.current = next;
    setJob(next);
  }, []);

  const finish = useCallback(
    (id: number, result: WebViewReel) => {
      const j = current.current;
      if (!j || j.id !== id) return;
      j.resolve(result);
      advance();
    },
    [advance],
  );

  useEffect(() => {
    setInstagramHandler(
      (code, mediaId, post) =>
        new Promise<WebViewReel>((resolve) => {
          queue.current.push({ id: nextId.current++, code, mediaId, post, resolve });
          if (!current.current) advance();
        }),
    );
    return () => setInstagramHandler(null);
  }, [advance]);

  // Never leave a Reel hanging if the page stalls.
  useEffect(() => {
    if (!job) return;
    const timer = setTimeout(() => finish(job.id, {}), TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [job, finish]);

  if (!job) return null;
  return (
    <View pointerEvents="none" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", opacity: 0 }}>
      <WebView
        key={job.id}
        source={{ uri: `https://www.instagram.com/${job.post ? "p" : "reel"}/${job.code}/` }}
        userAgent={IG_WEBVIEW_UA}
        style={{ width: 400, height: 760 }}
        sharedCookiesEnabled
        thirdPartyCookiesEnabled
        domStorageEnabled
        javaScriptEnabled
        mediaPlaybackRequiresUserAction
        injectedJavaScriptBeforeContentLoaded={IG_MUTE_SCRIPT}
        injectedJavaScript={reelFinderScript(job.code, job.mediaId, job.post)}
        onMessage={(e) => {
          try {
            finish(job.id, JSON.parse(e.nativeEvent.data) as WebViewReel);
          } catch {
            finish(job.id, {});
          }
        }}
        onError={() => finish(job.id, {})}
      />
    </View>
  );
}
