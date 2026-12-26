import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { ScrollView, Share, Text, View } from "react-native";
import { NoteVersions } from "../../src/components/NoteVersions";
import { Cost, costLine } from "../../src/components/Cost";
import { summaryToText } from "../../src/prompt";
import { useStore } from "../../src/store";
import { space, useTheme } from "../../src/theme";
import { Chip, Empty, IconButton, Pill, SourceBadge, SummaryView, confirmAction, formatDay, styles } from "../../src/ui";

export default function Note() {
  const t = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { items, folders, moveMany, remove } = useStore();
  const item = items.find((i) => i.id === id);

  if (!item?.result) return <Empty title="Note not found" body="It may have been deleted." />;
  const r = item.result;
  const link = item.kind === "file" ? "" : item.url;
  const folder = folders.find((f) => f.id === item.folderId);

  const share = () => Share.share({ message: summaryToText(r, link) });

  const del = () =>
    confirmAction("Delete this note?", "This cannot be undone.", "Delete", () => {
      remove(item.id);
      router.back();
    });

  const header = (
    <Stack.Screen
      options={{
        title: "",
        headerRight: () => (
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <IconButton name="create-outline" label="Edit note" onPress={() => router.push({ pathname: "/edit/[id]", params: { id: item.id } })} />
            <IconButton name="share-outline" label="Share note" onPress={share} />
            <IconButton name="trash-outline" label="Delete note" onPress={del} color={t.danger} />
          </View>
        ),
      }}
    />
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      {header}
      <NoteVersions item={item}>
    <ScrollView
      contentContainerStyle={{ padding: space(5), paddingBottom: space(30), maxWidth: 760, width: "100%", alignSelf: "center" }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: space(2.5), marginBottom: space(3) }}>
        <SourceBadge item={item} />
        {folder && <Pill label={folder.name} tone="accent" icon="folder" />}
        <Text style={{ color: t.muted, fontSize: 13 }}>{[formatDay(item.savedAt ?? item.createdAt), costLine(item)].filter(Boolean).join("  ·  ")}</Text>
      </View>

      <SummaryView summary={r} url={link} />
      <Cost item={item} />

      <Text style={[styles.label, { color: t.muted, marginTop: space(8), marginBottom: space(2) }]}>Folder</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {folders.map((f) => (
          <Chip key={f.id} label={f.name} active={item.folderId === f.id} onPress={() => moveMany([item.id], f.id)} />
        ))}
        <Chip label="No folder" active={!folder} onPress={() => moveMany([item.id], undefined)} />
      </View>
    </ScrollView>
      </NoteVersions>
    </View>
  );
}
