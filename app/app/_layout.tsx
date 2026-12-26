import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ShareIntentProvider, useShareIntentContext } from "expo-share-intent";
import { useEffect, useRef, type ReactNode } from "react";
import { Appearance, Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { InstagramFetcher } from "../src/components/InstagramFetcher";
import { StoreProvider, useStore } from "../src/store";
import { ThemeChoice, useDark, useTheme } from "../src/theme";

function ShareCatcher() {
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntentContext();
  const { loaded, addLink, addFile } = useStore();
  const router = useRouter();
  const handling = useRef(false);

  useEffect(() => {
    if (!loaded || !hasShareIntent || handling.current) return;
    handling.current = true;

    const finish = (res: { ok: boolean; reason?: string }) => {
      resetShareIntent();
      handling.current = false;
      router.replace({
        pathname: "/shared",
        params: { ok: res.ok ? "1" : "0", reason: res.reason ?? "" },
      });
    };

    const files = shareIntent.files ?? [];
    if (files.length) {
      // A video shared from the gallery or a file manager.
      Promise.all(
        files.map((f) => addFile({ uri: f.path, name: f.fileName, mime: f.mimeType, size: f.size })),
      ).then((results) => {
        const added = results.filter((r) => r.ok).length;
        if (added) finish({ ok: true, reason: added > 1 ? `${added} videos added.` : undefined });
        else finish(results[0] ?? { ok: false, reason: "Could not read that video." });
      });
      return;
    }
    // A link shared from Instagram or YouTube.
    finish(addLink(shareIntent.webUrl ?? shareIntent.text ?? ""));
  }, [loaded, hasShareIntent, shareIntent, addLink, addFile, resetShareIntent, router]);

  return null;
}

/** Hands the light or dark choice to every screen, and to the parts Android draws: alerts and the keyboard. */
function Themed({ children }: { children: ReactNode }) {
  const { settings, loaded } = useStore();
  const mode = settings.theme ?? "system";
  useEffect(() => {
    if (loaded && Platform.OS !== "web") Appearance.setColorScheme(mode === "system" ? "unspecified" : mode);
  }, [mode, loaded]);
  return <ThemeChoice.Provider value={mode}>{children}</ThemeChoice.Provider>;
}

function AppStack() {
  const t = useTheme();
  const dark = useDark();
  return (
    <>
      <StatusBar style={dark ? "light" : "dark"} />
      <ShareCatcher />
      {Platform.OS !== "web" && <InstagramFetcher />}
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: t.bg },
          headerTintColor: t.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: t.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="review" options={{ title: "Review" }} />
        <Stack.Screen name="folder/[id]" options={{ title: "" }} />
        <Stack.Screen name="note/[id]" options={{ title: "" }} />
        <Stack.Screen name="style/[id]" options={{ title: "Style" }} />
        <Stack.Screen name="edit/[id]" options={{ title: "Edit note" }} />
        <Stack.Screen name="instagram-login" options={{ title: "Instagram" }} />
        <Stack.Screen
          name="shared"
          options={{ headerShown: false, animation: "fade", gestureEnabled: false }}
        />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <ShareIntentProvider options={{ disabled: Platform.OS === "web", resetOnBackground: true }}>
      <SafeAreaProvider>
        <StoreProvider>
          <Themed>
            <AppStack />
          </Themed>
        </StoreProvider>
      </SafeAreaProvider>
    </ShareIntentProvider>
  );
}
