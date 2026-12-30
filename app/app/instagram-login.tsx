import { playStore } from "../src/play";
import { Stack, useRouter } from "expo-router";
import { useState } from "react";
import { Platform, Text, View } from "react-native";
import { WebView } from "react-native-webview";
import { IG_LOGIN_WATCH_SCRIPT, IG_WEBVIEW_UA } from "../src/igBridge";
import { useStore } from "../src/store";
import { space, useTheme } from "../src/theme";
import { Button } from "../src/ui";

/** Instagram's own login page. The password goes to Instagram only. Reelbrain keeps the cookies on this phone. */
export default function InstagramLogin() {
  const t = useTheme();
  const router = useRouter();
  const { settings, updateSettings } = useStore();
  const [loggedIn, setLoggedIn] = useState(!!settings.instagramLoggedIn);

  if (playStore || Platform.OS === "web") {
    return (
      <View style={{ flex: 1, padding: space(4), backgroundColor: t.bg }}>
        <Text style={{ color: t.text }}>{playStore ? "Instagram login is not available in the Play build. Share a permitted file or your own notes." : "Instagram login works in the phone app only."}</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <Stack.Screen options={{ title: "Instagram" }} />
      <View style={{ padding: space(3), gap: space(2) }}>
        <Text style={{ color: loggedIn ? t.ok : t.muted, fontWeight: "600" }}>
          {loggedIn
            ? "Logged in. Reelbrain now opens Reels as you."
            : "Log in below. Your password goes to Instagram only."}
        </Text>
        {loggedIn && <Button label="Done" onPress={() => router.back()} />}
      </View>
      <WebView
        source={{ uri: loggedIn ? "https://www.instagram.com/" : "https://www.instagram.com/accounts/login/" }}
        userAgent={IG_WEBVIEW_UA}
        style={{ flex: 1 }}
        sharedCookiesEnabled
        thirdPartyCookiesEnabled
        domStorageEnabled
        injectedJavaScript={IG_LOGIN_WATCH_SCRIPT}
        onMessage={(e) => {
          try {
            const now = !!JSON.parse(e.nativeEvent.data).loggedIn;
            setLoggedIn(now);
            if (now !== !!settings.instagramLoggedIn) updateSettings({ instagramLoggedIn: now });
          } catch {
            // Ignore messages from the page itself.
          }
        }}
      />
    </View>
  );
}
