import { Tabs } from "expo-router";
import { Text, View, type ColorValue } from "react-native";
import { useStore } from "../../src/store";
import { space, useDark, useTheme } from "../../src/theme";
import { Icon, IconButton, Logo, type IconName } from "../../src/ui";

const tabIcon =
  (on: IconName, off: IconName) =>
  ({ color, focused }: { color: ColorValue; focused: boolean }) => (
    <Icon name={focused ? on : off} size={22} color={color as string} />
  );

export default function TabsLayout() {
  const t = useTheme();
  const dark = useDark();
  const { items, updateSettings } = useStore();
  const ready = items.filter((i) => i.status === "ready").length;
  return (
    <Tabs
      screenOptions={{
        // The bar would sit between the form and the keyboard.
        tabBarHideOnKeyboard: true,
        headerStyle: { backgroundColor: t.bg },
        headerTintColor: t.text,
        headerShadowVisible: false,
        headerRight: () => (
          <View style={{ paddingRight: space(2) }}>
            <IconButton name={dark ? "sunny-outline" : "moon-outline"} label={dark ? "Switch to light mode" : "Switch to dark mode"} onPress={() => updateSettings({ theme: dark ? "light" : "dark" })} />
          </View>
        ),
        headerTitleAlign: "left",
        headerTitleStyle: { fontWeight: "800", fontSize: 24 },
        sceneStyle: { backgroundColor: t.bg },
        tabBarStyle: { backgroundColor: t.card, borderTopColor: t.border },
        tabBarActiveTintColor: t.accent,
        tabBarInactiveTintColor: t.muted,
        tabBarLabelStyle: { fontWeight: "600" },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Inbox",
          headerTitle: () => (
            <View style={{ flexDirection: "row", alignItems: "center", gap: space(2.5) }}>
              <Logo size={34} />
              <Text style={{ color: t.text, fontSize: 24, fontWeight: "800", letterSpacing: -0.3 }}>Reelbrain</Text>
            </View>
          ),
          tabBarIcon: tabIcon("file-tray-full", "file-tray-full-outline"),
          tabBarBadge: ready > 0 ? ready : undefined,
          tabBarBadgeStyle: { backgroundColor: t.accent, color: t.accentText },
        }}
      />
      <Tabs.Screen name="notes" options={{ title: "Notes", tabBarIcon: tabIcon("reader", "reader-outline") }} />
      <Tabs.Screen name="settings" options={{ title: "Settings", tabBarIcon: tabIcon("settings", "settings-outline") }} />
    </Tabs>
  );
}
