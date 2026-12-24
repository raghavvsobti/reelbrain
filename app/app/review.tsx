import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PageView } from "../src/components/PageView";
import { pageLinks } from "../src/page";
import { useStore } from "../src/store";
import { space, useTheme } from "../src/theme";
import { Button, Chip, Empty, PageCard, PageSwitch, SummaryView, styles } from "../src/ui";

// Step through every ready summary: read, pick a folder, save, next.
export default function Review() {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { start } = useLocalSearchParams<{ start?: string }>();
  const { items, folders, saveTo, remove, createFolder, makePage } = useStore();
  const [plain, setPlain] = useState(false);

  // Freeze the order when the screen opens; append items that finish later.
  const [order, setOrder] = useState<string[]>(() => {
    const ids = items.filter((i) => i.status === "ready").map((i) => i.id).reverse();
    if (start && ids.includes(start)) return [start, ...ids.filter((id) => id !== start)];
    return ids;
  });
  const [pos, setPos] = useState(0);
  const [folderId, setFolderId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    const fresh = items.filter((i) => i.status === "ready" && !order.includes(i.id)).map((i) => i.id);
    if (fresh.length) setOrder((o) => [...o, ...fresh]);
  }, [items, order]);

  const item = useMemo(() => items.find((i) => i.id === order[pos]), [items, order, pos]);

  // Skip entries removed elsewhere.
  useEffect(() => {
    if (!item && pos < order.length) setPos((p) => p + 1);
  }, [item, pos, order.length]);

  // Keep the last folder selected, so saving a run of similar videos is one tap.
  useEffect(() => {
    if (folderId && !folders.some((f) => f.id === folderId)) setFolderId(null);
  }, [folders, folderId]);

  const next = () => {
    setAdding(false);
    setNewName("");
    setPos((p) => p + 1);
  };

  const save = () => {
    if (!item) return;
    let target = folderId;
    if (adding && newName.trim()) {
      target = createFolder(newName).id;
      setFolderId(target);
    }
    if (!target) return;
    saveTo(item.id, target);
    next();
  };

  if (!item || pos >= order.length) {
    return (
      <View style={{ flex: 1, backgroundColor: t.bg, padding: space(4) }}>
        <Stack.Screen options={{ title: "Review" }} />
        <Empty title="All caught up" body="Every summary is sorted. Share more Reels or Shorts to fill the inbox." />
        <Button label="Back to inbox" onPress={() => router.back()} />
      </View>
    );
  }

  const canSave = Boolean(folderId) || (adding && newName.trim().length > 0);

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <Stack.Screen options={{ title: `${pos + 1} of ${order.length}` }} />
      {item.page === "ready" && <PageSwitch plain={plain} onChange={setPlain} />}
      {item.page === "ready" && item.result && !plain ? (
        <PageView
          key={item.id}
          id={item.id}
          version={item.pageVersion ?? 0}
          links={pageLinks(item.result, item.kind === "file" ? "" : item.url)}
          onMissing={() => setPlain(true)}
        />
      ) : (
      <ScrollView contentContainerStyle={{ padding: space(5), paddingBottom: space(8) }}>
        {item.result && item.page !== "ready" && <PageCard item={item} onMake={() => makePage(item.id)} />}
        {item.result ? (
          <SummaryView summary={item.result} url={item.kind === "file" ? "" : item.url} />
        ) : (
          <Text style={{ color: t.muted }}>This one is no longer ready.</Text>
        )}
      </ScrollView>
      )}

      <View
        style={{
          borderTopWidth: 1,
          borderColor: t.border,
          backgroundColor: t.card,
          padding: space(4),
          paddingBottom: space(4) + insets.bottom,
        }}
      >
        <Text style={[styles.label, { color: t.muted, marginBottom: space(2) }]}>Save to</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {folders.map((f) => (
            <Chip
              key={f.id}
              label={f.name}
              active={!adding && folderId === f.id}
              onPress={() => {
                setAdding(false);
                setFolderId(f.id);
              }}
            />
          ))}
          <Chip label="+ New folder" active={adding} onPress={() => setAdding(true)} />
        </View>
        {adding && (
          <TextInput
            autoFocus
            value={newName}
            onChangeText={setNewName}
            onSubmitEditing={save}
            placeholder="Folder name, e.g. Fitness"
            placeholderTextColor={t.muted}
            style={[styles.input, { color: t.text, borderColor: t.border, marginBottom: space(3) }]}
          />
        )}
        <View style={{ flexDirection: "row", gap: space(2), marginTop: space(1) }}>
          <Button
            label="Discard"
            kind="danger"
            onPress={() => {
              remove(item.id);
              next();
            }}
          />
          <Button label="Skip" kind="ghost" onPress={next} />
          <Button label="Save & next" onPress={save} disabled={!canSave} style={{ flex: 1 }} />
        </View>
      </View>
    </View>
  );
}
