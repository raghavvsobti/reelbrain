import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Alert, FlatList, Platform, Pressable, Text, TextInput, View } from "react-native";
import { useStore } from "../../src/store";
import { space, useTheme } from "../../src/theme";
import { Button, Empty, sourceLabel, styles } from "../../src/ui";

export default function FolderScreen() {
  const t = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { folders, items, renameFolder, deleteFolder } = useStore();
  const folder = folders.find((f) => f.id === id);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(folder?.name ?? "");

  if (!folder) return <Empty title="Folder not found" body="It may have been deleted." />;

  const notes = items
    .filter((i) => i.status === "saved" && i.folderId === id)
    .sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0));

  const confirmDelete = () => {
    const run = () => {
      deleteFolder(folder.id);
      router.back();
    };
    const msg = "Its notes stay in Notes, with no folder.";
    if (Platform.OS === "web") {
      if (window.confirm(`Delete "${folder.name}"? ${msg}`)) run();
    } else {
      Alert.alert(`Delete "${folder.name}"?`, msg, [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: run },
      ]);
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: folder.name }} />
      <FlatList
        style={{ backgroundColor: t.bg }}
        contentContainerStyle={{ padding: space(4), paddingBottom: space(10) }}
        data={notes}
        keyExtractor={(i) => i.id}
        ListHeaderComponent={
          editing ? (
            <View style={{ flexDirection: "row", gap: space(2), marginBottom: space(4) }}>
              <TextInput
                value={name}
                onChangeText={setName}
                autoFocus
                style={[styles.input, { flex: 1, color: t.text, borderColor: t.border, backgroundColor: t.card }]}
              />
              <Button
                label="Done"
                onPress={() => {
                  if (name.trim()) renameFolder(folder.id, name);
                  setEditing(false);
                }}
              />
            </View>
          ) : (
            <View style={{ flexDirection: "row", gap: space(2), marginBottom: space(4) }}>
              <Button label="Rename" kind="ghost" icon="create-outline" onPress={() => setEditing(true)} />
              <Button label="Delete folder" kind="danger" icon="trash-outline" onPress={confirmDelete} />
            </View>
          )
        }
        ListEmptyComponent={<Empty title="Nothing here yet" body="Save summaries to this folder from Review, or move notes here from Notes." />}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push(`/note/${item.id}`)}
            style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}
          >
            <Text style={[styles.label, { color: t.accent, marginBottom: space(1.5) }]}>{sourceLabel(item)}</Text>
            <Text style={{ color: t.text, fontSize: 16, fontWeight: "700" }}>{item.result?.title}</Text>
            <Text style={{ color: t.muted, marginTop: space(1.5) }} numberOfLines={2}>
              {item.result?.summary}
            </Text>
          </Pressable>
        )}
      />
    </>
  );
}
