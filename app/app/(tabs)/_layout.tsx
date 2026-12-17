import { Tabs } from "expo-router";
import { Text } from "react-native";
import { useStore } from "../../src/store";
import { useTheme } from "../../src/theme";

const icon = (glyph: string) => ({ color }: { color: import("react-native").ColorValue }) => (
  <Text style={{ color, fontSize: 18, fontWeight: "700" }}>{glyph}</Text>
);

export default function TabsLayout() {
  const t = useTheme();
  const { items } = useStore();
  const ready = items.filter((i) => i.status === "ready").length;
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: t.bg },
        headerTintColor: t.text,
        headerShadowVisible: false,
        headerTitleStyle: { fontWeight: "800", fontSize: 22 },
        sceneStyle: { backgroundColor: t.bg },
        tabBarStyle: { backgroundColor: t.card, borderTopColor: t.border },
        tabBarActiveTintColor: t.accent,
        tabBarInactiveTintColor: t.muted,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Inbox",
          tabBarIcon: icon("▤"),
          tabBarBadge: ready > 0 ? ready : undefined,
          tabBarBadgeStyle: { backgroundColor: t.accent, color: t.accentText },
        }}
      />
      <Tabs.Screen name="library" options={{ title: "Library", tabBarIcon: icon("▦") }} />
      <Tabs.Screen name="settings" options={{ title: "Settings", tabBarIcon: icon("⚙") }} />
    </Tabs>
  );
}
