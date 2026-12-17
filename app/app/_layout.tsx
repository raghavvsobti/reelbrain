import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ShareIntentProvider, useShareIntentContext } from "expo-share-intent";
import { useEffect } from "react";
import { Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StoreProvider, useStore } from "../src/store";
import { useTheme } from "../src/theme";

function ShareCatcher() {
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntentContext();
  const { loaded, addLink } = useStore();
  const router = useRouter();

  useEffect(() => {
    if (!loaded || !hasShareIntent) return;
    const res = addLink(shareIntent.webUrl ?? shareIntent.text ?? "");
    resetShareIntent();
    router.replace({
      pathname: "/shared",
      params: { ok: res.ok ? "1" : "0", reason: res.reason ?? "" },
    });
  }, [loaded, hasShareIntent, shareIntent, addLink, resetShareIntent, router]);

  return null;
}

function AppStack() {
  const t = useTheme();
  return (
    <>
      <StatusBar style="auto" />
      <ShareCatcher />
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
          <AppStack />
        </StoreProvider>
      </SafeAreaProvider>
    </ShareIntentProvider>
  );
}
