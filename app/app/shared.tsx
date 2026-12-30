import { playStore } from "../src/play";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { BackHandler, Platform, Text, View } from "react-native";
import { useStore } from "../src/store";
import { space, useTheme } from "../src/theme";
import { Button } from "../src/ui";

// Shown for a moment after a share. Then the app closes so you keep scrolling.
export default function Shared() {
  const t = useTheme();
  const router = useRouter();
  const { items } = useStore();
  const { ok, reason } = useLocalSearchParams<{ ok: string; reason: string }>();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queued = items.filter((i) => i.status !== "saved").length;
  const success = ok === "1";

  useEffect(() => {
    if (Platform.OS !== "android") return;
    timer.current = setTimeout(() => BackHandler.exitApp(), success ? 1300 : 2600);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [success]);

  const openInbox = () => {
    if (timer.current) clearTimeout(timer.current);
    router.replace("/");
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, alignItems: "center", justifyContent: "center", padding: space(8) }}>
      <View
        style={{
          width: 88,
          height: 88,
          borderRadius: 44,
          backgroundColor: success ? t.accent : t.border,
          alignItems: "center",
          justifyContent: "center",
          marginBottom: space(6),
        }}
      >
        <Text style={{ fontSize: 44, color: success ? t.accentText : t.text, fontWeight: "800" }}>
          {success ? "✓" : "!"}
        </Text>
      </View>
      <Text style={{ color: t.text, fontSize: 24, fontWeight: "800", marginBottom: space(2) }}>
        {success ? "Added to your queue" : "Couldn't add this"}
      </Text>
      <Text style={{ color: t.muted, fontSize: 16, textAlign: "center", marginBottom: space(8) }}>
        {success
          ? reason || (playStore ? "Saved locally. Open Inbox and approve sending each item before summarization." : `${queued} in your inbox. Keep scrolling. Reelbrain summarizes in the background.`)
          : reason || "Share a link, a video, pictures or text."}
      </Text>
      <Button label="Open inbox" kind="ghost" onPress={openInbox} />
    </View>
  );
}
