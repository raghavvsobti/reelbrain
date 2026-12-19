import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from "react-native";
import { sectionsToText, textToSections } from "../../src/prompt";
import { useStore } from "../../src/store";
import { space, useTheme } from "../../src/theme";
import { Button, Chip, Empty, styles } from "../../src/ui";

const lines = (s: string) =>
  s
    .split("\n")
    .map((l) => l.replace(/^\s*(?:[-•*→]|\d+[.)])\s*/, "").trim())
    .filter(Boolean);

const tagList = (s: string) => [
  ...new Set(
    s
      .split(/[,\n]/)
      .map((x) => x.trim().replace(/^#+/, "").trim().toLowerCase())
      .filter(Boolean),
  ),
];

/** Writes a new note or edits a saved one. The route id is "new" for a new note. */
export default function EditNote() {
  const t = useTheme();
  const router = useRouter();
  const { id, folder: startFolder } = useLocalSearchParams<{ id: string; folder?: string }>();
  const { items, folders, createFolder, createNote, updateNote } = useStore();
  const isNew = id === "new";
  const item = isNew ? undefined : items.find((i) => i.id === id);
  const r = item?.result;

  const [title, setTitle] = useState(r?.title ?? "");
  const [takeaway, setTakeaway] = useState(r?.takeaway ?? "");
  const [details, setDetails] = useState(sectionsToText(r?.sections));
  const [mentions, setMentions] = useState((r?.mentions ?? []).join("\n"));
  const [summary, setSummary] = useState(r?.summary ?? "");
  const [points, setPoints] = useState((r?.keyPoints ?? []).join("\n"));
  const [actions, setActions] = useState((r?.actionItems ?? []).join("\n"));
  const [tags, setTags] = useState((r?.tags ?? []).join(", "));
  const [url, setUrl] = useState(item && item.kind !== "file" ? item.url : "");
  const [folderId, setFolderId] = useState<string | undefined>(item?.folderId ?? (startFolder || undefined));
  const [newFolder, setNewFolder] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");

  if (!isNew && !r) return <Empty title="Note not found" body="It may have been deleted." />;

  const save = () => {
    if (!title.trim()) return setError("Give the note a title.");
    const target = adding && newFolder.trim() ? createFolder(newFolder).id : folderId;
    const note = {
      result: {
        title: title.trim(),
        summary: summary.trim(),
        takeaway: takeaway.trim() || undefined,
        sections: textToSections(details),
        mentions: lines(mentions),
        keyPoints: lines(points),
        actionItems: lines(actions),
        tags: tagList(tags),
        source: r?.source ?? ("video" as const),
      },
      folderId: target,
      url: item?.kind === "file" ? undefined : url,
    };
    if (isNew) {
      const made = createNote(note);
      router.replace(`/note/${made.id}`);
    } else {
      updateNote(item!.id, note);
      router.back();
    }
  };

  const field = [styles.input, { color: t.text, borderColor: t.border, backgroundColor: t.card }];
  const area = [...field, { minHeight: 96, textAlignVertical: "top" as const }];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Stack.Screen options={{ title: isNew ? "New note" : "Edit note" }} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: space(4), paddingBottom: space(12), maxWidth: 760, width: "100%", alignSelf: "center" }}
      >
        <Label text="Title" />
        <TextInput
          value={title}
          onChangeText={(v) => {
            setTitle(v);
            setError("");
          }}
          placeholder="What is this note about?"
          placeholderTextColor={t.muted}
          autoFocus={isNew}
          style={[...field, { fontSize: 18, fontWeight: "700" }]}
        />
        {error ? <Text style={{ color: t.danger, marginTop: space(1.5) }}>{error}</Text> : null}

        <Label text="Takeaway" hint="One line to remember. Optional" />
        <TextInput value={takeaway} onChangeText={setTakeaway} multiline placeholder="The single most useful idea" placeholderTextColor={t.muted} style={field} />

        <Label text="Summary" />
        <TextInput value={summary} onChangeText={setSummary} multiline placeholder="Two or three sentences" placeholderTextColor={t.muted} style={area} />

        <Label text="Key points" hint="One per line" />
        <TextInput value={points} onChangeText={setPoints} multiline placeholder={"First point\nSecond point"} placeholderTextColor={t.muted} style={area} />

        <Label text="Details" hint="Start a heading with #. One item per line" />
        <TextInput value={details} onChangeText={setDetails} multiline placeholder={"# Ingredients\n2 eggs\n\n# Steps\nWhisk the eggs"} placeholderTextColor={t.muted} style={[...area, { minHeight: 140 }]} />

        <Label text="Do this" hint="One per line. Optional" />
        <TextInput value={actions} onChangeText={setActions} multiline placeholder="An action to take" placeholderTextColor={t.muted} style={[...area, { minHeight: 72 }]} />

        <Label text="Mentioned" hint="Products, tools, people. One per line" />
        <TextInput value={mentions} onChangeText={setMentions} multiline placeholder="A product or person named" placeholderTextColor={t.muted} style={[...area, { minHeight: 72 }]} />

        <Label text="Tags" hint="Split with commas" />
        <TextInput value={tags} onChangeText={setTags} autoCapitalize="none" placeholder="fitness, sleep" placeholderTextColor={t.muted} style={field} />

        {item?.kind !== "file" && (
          <>
            <Label text="Link" hint="Optional" />
            <TextInput
              value={url}
              onChangeText={setUrl}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              placeholder="https://"
              placeholderTextColor={t.muted}
              style={field}
            />
          </>
        )}

        <Label text="Folder" />
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {folders.map((f) => (
            <Chip
              key={f.id}
              label={f.name}
              active={!adding && folderId === f.id}
              onPress={() => {
                setFolderId(f.id);
                setAdding(false);
              }}
            />
          ))}
          <Chip
            label="No folder"
            active={!adding && !folderId}
            onPress={() => {
              setFolderId(undefined);
              setAdding(false);
            }}
          />
          <Chip label="+ New folder" active={adding} onPress={() => setAdding(true)} />
        </View>
        {adding && (
          <TextInput
            autoFocus
            value={newFolder}
            onChangeText={setNewFolder}
            placeholder="Folder name"
            placeholderTextColor={t.muted}
            style={[...field, { marginTop: space(1) }]}
          />
        )}

        <View style={{ flexDirection: "row", gap: space(2), marginTop: space(7) }}>
          <Button label="Cancel" kind="ghost" onPress={() => router.back()} />
          <Button label={isNew ? "Create note" : "Save changes"} icon="checkmark" onPress={save} style={{ flex: 1 }} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Label({ text, hint }: { text: string; hint?: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", gap: space(2), marginTop: space(5), marginBottom: space(2) }}>
      <Text style={[styles.label, { color: t.text }]}>{text}</Text>
      {hint ? <Text style={{ color: t.muted, fontSize: 12 }}>{hint}</Text> : null}
    </View>
  );
}
