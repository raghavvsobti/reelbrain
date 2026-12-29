import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NoteVersions } from "../src/components/NoteVersions";
import { Cost } from "../src/components/Cost";
import { KeyboardRoom } from "../src/keyboard";
import { useStore } from "../src/store";
import { space, useTheme } from "../src/theme";
import { Button, Chip, Empty, SummaryView, styles } from "../src/ui";

// Step through every ready summary: read, pick a folder, save, next.
export default function Review() {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { start } = useLocalSearchParams<{ start?: string }>();
  const { items, folders, saveTo, remove, createFolder } = useStore();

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
  const [full, setFull] = useState(false);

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

  // A note written with a folder in mind opens on that folder.
  useEffect(() => {
    if (item?.folderId) setFolderId(item.folderId);
  }, [item?.id]);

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
    <KeyboardRoom on={adding} inset style={{ backgroundColor: t.bg }}>
      <Stack.Screen options={{ title: `${pos + 1} of ${order.length}` }} />
      <NoteVersions key={item.id} item={item} review onFull={setFull}>
      <ScrollView contentContainerStyle={{ padding: space(5), paddingBottom: space(24) }}>
        {item.result ? (
          <>
            <SummaryView summary={item.result} url={item.kind === "file" ? "" : item.url} />
            <Cost item={item} />
          </>
        ) : (
          <Text style={{ color: t.muted }}>This one is no longer ready.</Text>
        )}
      </ScrollView>
      </NoteVersions>

      <View
        style={{
          display: full ? "none" : "flex",
          borderTopWidth: 1,
          borderColor: t.border,
          backgroundColor: t.card,
          paddingHorizontal: space(4),
          paddingTop: space(3),
          paddingBottom: space(3) + insets.bottom,
        }}
      >
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -space(4) }} contentContainerStyle={{ paddingHorizontal: space(4) }}>
          <Chip label="+ New folder" active={adding} onPress={() => setAdding(true)} />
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
        </ScrollView>
        {adding && (
          <TextInput
            autoFocus
            value={newName}
            onChangeText={setNewName}
            onSubmitEditing={save}
            returnKeyType="done"
            accessibilityLabel="New folder name"
            placeholder="Folder name, e.g. Fitness"
            placeholderTextColor={t.muted}
            style={[styles.input, { color: t.text, borderColor: t.border, marginTop: space(1), marginBottom: space(3) }]}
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
    </KeyboardRoom>
  );
}
