import { playStore } from "../src/play";
import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ShareIntentProvider, useShareIntentContext } from "expo-share-intent";
import { useEffect, useRef, type ReactNode } from "react";
import { ActivityIndicator, Appearance, Modal, Platform, Pressable, Text, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { InstagramFetcher } from "../src/components/InstagramFetcher";
import { StoreProvider, useStore } from "../src/store";
import { ThemeChoice, useDark, useTheme } from "../src/theme";

function ShareCatcher() {
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntentContext();
  const { loaded, addShared, addFile, addPictures } = useStore();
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
      // Shared from the gallery, a file manager or a screenshot. Pictures shared together are one post, so they make one note.
      const isPicture = (f: (typeof files)[number]) => f.mimeType?.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif|gif)$/i.test(f.fileName ?? "");
      const pictures = files.filter(isPicture);
      const videos = files.filter((f) => !isPicture(f));
      Promise.all([
        ...(pictures.length ? [addPictures(pictures.map((f) => ({ uri: f.path, name: f.fileName, mime: f.mimeType })), shareIntent.text ?? undefined)] : []),
        ...videos.map((f) => addFile({ uri: f.path, name: f.fileName, mime: f.mimeType, size: f.size })),
      ])
        .then((results) => {
          const added = results.filter((r) => r.ok);
          if (added.length) finish({ ok: true, reason: added.length > 1 ? `${added.length} notes on the way.` : added[0].reason });
          else finish(results[0] ?? { ok: false, reason: "Could not read that file." });
        })
        .catch(() => finish({ ok: false, reason: "Could not read that file." }));
      return;
    }
    // A link, or the words of a post.
    finish(addShared(shareIntent.text || shareIntent.webUrl || ""));
  }, [loaded, hasShareIntent, shareIntent, addShared, addFile, addPictures, resetShareIntent, router]);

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
  const { loaded, loadError, retryLoad } = useStore();
  return (
    <>
      <StatusBar style={dark ? "light" : "dark"} />
      <ShareCatcher />
      {!playStore && Platform.OS !== "web" && <InstagramFetcher />}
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
      {!loaded && (
        <Modal visible animationType="none" onRequestClose={() => {}}>
          <View style={{ flex: 1, backgroundColor: t.bg, alignItems: "center", justifyContent: "center", padding: 28, gap: 16 }}>
            {loadError ? (
              <>
                <Text accessibilityRole="header" style={{ color: t.text, fontSize: 22, fontWeight: "700", textAlign: "center" }}>Couldn't open your notes</Text>
                <Text style={{ color: t.text, textAlign: "center", lineHeight: 22 }}>Your saved library hasn't been overwritten. Try loading it again. If this continues, don't clear app data or uninstall the app.</Text>
                <Pressable accessibilityRole="button" onPress={retryLoad} style={{ borderColor: t.accent, borderWidth: 1, borderRadius: 12, paddingHorizontal: 24, paddingVertical: 12 }}>
                  <Text style={{ color: t.text, fontWeight: "700" }}>Retry</Text>
                </Pressable>
              </>
            ) : <ActivityIndicator color={t.accent} accessibilityLabel="Loading your notes" />}
          </View>
        </Modal>
      )}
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
