import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Alert, Platform, ScrollView, Share, Text, View } from "react-native";
import { useStore } from "../../src/store";
import { space, useTheme } from "../../src/theme";
import { Button, Chip, Empty, SummaryView, styles } from "../../src/ui";

export default function Note() {
  const t = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { items, folders, saveTo, remove } = useStore();
  const item = items.find((i) => i.id === id);

  if (!item?.result) return <Empty title="Note not found" body="It may have been deleted." />;
  const r = item.result;

  const share = () =>
    Share.share({
      message: [
        r.title,
        "",
        r.summary,
        "",
        ...r.keyPoints.map((p, i) => `${i + 1}. ${p}`),
        ...(r.actionItems.length ? ["", "Do this:", ...r.actionItems.map((a) => `- ${a}`)] : []),
        ...(item.kind === "file" ? [] : ["", item.url]),
      ].join("\n"),
    });

  const del = () => {
    const run = () => {
      remove(item.id);
      router.back();
    };
    if (Platform.OS === "web") {
      if (window.confirm("Delete this note?")) run();
    } else {
      Alert.alert("Delete this note?", undefined, [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: run },
      ]);
    }
  };

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space(5), paddingBottom: space(12) }}>
      <Stack.Screen options={{ title: "" }} />
      <SummaryView summary={r} url={item.kind === "file" ? "" : item.url} />

      <Text style={[styles.label, { color: t.muted, marginTop: space(8), marginBottom: space(2) }]}>Folder</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {folders.map((f) => (
          <Chip key={f.id} label={f.name} active={item.folderId === f.id} onPress={() => saveTo(item.id, f.id)} />
        ))}
      </View>

      <View style={{ flexDirection: "row", gap: space(2), marginTop: space(6) }}>
        <Button label="Share" kind="ghost" onPress={share} style={{ flex: 1 }} />
        <Button label="Delete" kind="danger" onPress={del} />
      </View>
    </ScrollView>
  );
}
