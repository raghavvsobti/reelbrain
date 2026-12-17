import { useRouter } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, Text, TextInput, View } from "react-native";
import { useStore } from "../../src/store";
import { space, useTheme } from "../../src/theme";
import { Button, Empty, styles } from "../../src/ui";

export default function Library() {
  const t = useTheme();
  const router = useRouter();
  const { folders, items, createFolder } = useStore();
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");

  const saved = items.filter((i) => i.status === "saved");
  const q = query.trim().toLowerCase();
  const hits = q
    ? saved.filter((i) =>
        [i.result?.title, i.result?.summary, ...(i.result?.keyPoints ?? []), ...(i.result?.tags ?? [])]
          .join(" ")
          .toLowerCase()
          .includes(q),
      )
    : [];

  const add = () => {
    if (!name.trim()) return;
    createFolder(name);
    setName("");
  };

  return (
    <FlatList
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={{ padding: space(4), paddingBottom: space(10) }}
      data={q ? [] : folders}
      keyExtractor={(f) => f.id}
      ListHeaderComponent={
        <View style={{ marginBottom: space(4) }}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search your notes"
            placeholderTextColor={t.muted}
            style={[styles.input, { color: t.text, borderColor: t.border, backgroundColor: t.card }]}
          />
          {q ? (
            <View style={{ marginTop: space(4) }}>
              <Text style={[styles.label, { color: t.muted, marginBottom: space(2) }]}>
                {hits.length} {hits.length === 1 ? "match" : "matches"}
              </Text>
              {hits.map((i) => (
                <Pressable
                  key={i.id}
                  onPress={() => router.push(`/note/${i.id}`)}
                  style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}
                >
                  <Text style={{ color: t.text, fontWeight: "700" }}>{i.result?.title}</Text>
                  <Text style={{ color: t.muted, marginTop: space(1) }} numberOfLines={2}>
                    {i.result?.summary}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <View style={{ flexDirection: "row", gap: space(2), marginTop: space(3) }}>
              <TextInput
                value={name}
                onChangeText={setName}
                onSubmitEditing={add}
                placeholder="New folder"
                placeholderTextColor={t.muted}
                style={[styles.input, { flex: 1, color: t.text, borderColor: t.border, backgroundColor: t.card }]}
              />
              <Button label="Create" kind="ghost" onPress={add} disabled={!name.trim()} />
            </View>
          )}
        </View>
      }
      ListEmptyComponent={
        q ? undefined : (
          <Empty title="No folders yet" body="Create one here, or make one while you review a summary." />
        )
      }
      renderItem={({ item: f }) => {
        const count = saved.filter((i) => i.folderId === f.id).length;
        return (
          <Pressable
            onPress={() => router.push(`/folder/${f.id}`)}
            style={[styles.card, { backgroundColor: t.card, borderColor: t.border, flexDirection: "row", alignItems: "center" }]}
          >
            <Text style={{ color: t.text, fontSize: 17, fontWeight: "700", flex: 1 }}>{f.name}</Text>
            <Text style={{ color: t.muted }}>
              {count} {count === 1 ? "note" : "notes"}
            </Text>
          </Pressable>
        );
      }}
    />
  );
}
