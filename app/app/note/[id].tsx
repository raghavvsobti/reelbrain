import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, Share, Text, View } from "react-native";
import { PageView } from "../../src/components/PageView";
import { pageLinks } from "../../src/page";
import { summaryToText } from "../../src/prompt";
import { useStore } from "../../src/store";
import { space, useTheme } from "../../src/theme";
import { Chip, Empty, IconButton, Pill, SourceBadge, SummaryView, PageCard, PageSwitch, confirmAction, formatDay, styles } from "../../src/ui";

export default function Note() {
  const t = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { items, folders, moveMany, remove, makePage } = useStore();
  const [plain, setPlain] = useState(false);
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
  const redraw = () =>
    confirmAction("Draw this page again?", "The AI makes a new version. The old page goes away.", "Draw again", () => makePage(item.id));

  if (item.page === "ready" && !plain)
    return (
      <View style={{ flex: 1, backgroundColor: t.bg }}>
        {header}
        <PageSwitch plain={false} onChange={setPlain} onRedraw={redraw} />
        <PageView id={item.id} version={item.pageVersion ?? 0} links={pageLinks(r, link)} onMissing={() => setPlain(true)} />
      </View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
    {header}
    {item.page === "ready" && <PageSwitch plain onChange={setPlain} onRedraw={redraw} />}
    <ScrollView
      contentContainerStyle={{ padding: space(5), paddingBottom: space(12), maxWidth: 760, width: "100%", alignSelf: "center" }}
    >
      {item.page !== "ready" && <PageCard item={item} onMake={() => makePage(item.id)} />}
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: space(2.5), marginBottom: space(3) }}>
        <SourceBadge item={item} />
        {folder && <Pill label={folder.name} tone="accent" icon="folder" />}
        <Text style={{ color: t.muted, fontSize: 13 }}>{formatDay(item.savedAt ?? item.createdAt)}</Text>
      </View>

      <SummaryView summary={r} url={link} />

      <Text style={[styles.label, { color: t.muted, marginTop: space(8), marginBottom: space(2) }]}>Folder</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {folders.map((f) => (
          <Chip key={f.id} label={f.name} active={item.folderId === f.id} onPress={() => moveMany([item.id], f.id)} />
        ))}
        <Chip label="No folder" active={!folder} onPress={() => moveMany([item.id], undefined)} />
      </View>
    </ScrollView>
    </View>
  );
}
