import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Linking, View } from "react-native";
import { WebView } from "react-native-webview";
import { loadPage, mayOpen, pageDocument } from "../page";
import { useDark, useTheme } from "../theme";
import type { NoteStyle } from "../types";

type Props = { id: string; style: string; look: NoteStyle["look"]; version: number; links: string[]; /** Room for the clock and camera, in points. */ top?: number; /** The reader scrolls down (false) or up (true). */ onBar?: (show: boolean) => void; onMissing?: () => void };

/** Shows a note page. It runs apart from the app, with no internet and no way to leave. */
export function PageView({ id, style, look, version, links, top = 0, onBar, onMissing }: Props) {
  const t = useTheme();
  const dark = useDark();
  const [body, setBody] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    setBody(null);
    loadPage(id, style).then((h) => on && (h ? setBody(h) : onMissing?.()));
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, style, version]);
  const html = useMemo(() => (body ? pageDocument(body, look, top, dark) : null), [body, look, top, dark]);

  if (!html)
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: t.bg }}>
        <ActivityIndicator color={t.accent} />
      </View>
    );
  return (
    <WebView
      source={{ html }}
      style={{ flex: 1, backgroundColor: t.bg }}
      // Every address reaches our own check below. The default would hand unknown ones to the phone.
      originWhitelist={["*"]}
      onShouldStartLoadWithRequest={(r) => r.url === "about:blank" || r.url.startsWith("data:text/html")}
      setSupportMultipleWindows={false}
      // Never turn on incognito here. On Android it deletes the whole app's cookies, Instagram login included.
      domStorageEnabled={false}
      allowFileAccess={false}
      thirdPartyCookiesEnabled={false}
      textZoom={100}
      overScrollMode="never"
      showsVerticalScrollIndicator={false}
      onMessage={(e) => {
        try {
          const { open, bar } = JSON.parse(e.nativeEvent.data);
          if (typeof bar === "boolean") onBar?.(bar);
          if (mayOpen(open, links)) Linking.openURL(open);
        } catch {
          // Not one of our messages.
        }
      }}
    />
  );
}
