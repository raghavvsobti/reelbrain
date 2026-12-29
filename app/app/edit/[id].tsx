import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { sectionsToText, textToSections } from "../../src/prompt";
import { KeyboardForm } from "../../src/keyboard";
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
  // The form copies the note once, when it opens. Before the notes are loaded it would copy nothing.
  return useStore().loaded ? <Editor /> : null;
}

function Editor() {
  const t = useTheme();
  const router = useRouter();
  const { id, folder: startFolder } = useLocalSearchParams<{ id: string; folder?: string }>();
  const { items, folders, settings, createFolder, createNote, updateNote, addText } = useStore();
  const isNew = id === "new";
  const item = isNew ? undefined : items.find((i) => i.id === id);
  const r = item?.result;

  // A note written by hand is a title and one text box. The other boxes open on request, or when they hold something.
  const [full, setFull] = useState(!!r && !!(r.takeaway || r.keyPoints.length || r.actionItems.length || r.mentions?.length || item?.platform !== "note"));
  const [body, setBody] = useState([r?.summary ?? "", sectionsToText(r?.sections)].filter(Boolean).join("\n\n"));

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

  // Words before the first # heading are the text. The rest is headings with items.
  const split = (text: string) => {
    const at = text.search(/^#/m);
    return at < 0 ? { summary: text.trim(), sections: "" } : { summary: text.slice(0, at).trim(), sections: text.slice(at) };
  };
  const openFull = () => {
    const x = split(body);
    setSummary(x.summary);
    setDetails(x.sections);
    setFull(true);
  };
  const pickFolder = () => (adding && newFolder.trim() ? createFolder(newFolder).id : folderId);

  const tidy = () => {
    const words = [title.trim(), body.trim()].filter(Boolean).join("\n\n");
    const res = addText(words, words.trim().length < 15 ? undefined : pickFolder());
    if (!res.ok) return setError(res.reason ?? "Write a little more first.");
    router.dismissTo("/");
  };

  const save = () => {
    // No title? The first line becomes it. A long first line also stays in the text, so no words get lost.
    const [line, ...rest] = body.trim().split("\n");
    const first = line.replace(/^#+\s*/, "").trim();
    const moved = !full && !title.trim() && first.length <= 80;
    const simple = full ? null : split(moved ? rest.join("\n") : body);
    const name = title.trim() || (full ? "" : first.slice(0, 80));
    if (!name) return setError(full ? "Give the note a title." : "Write something first.");
    const target = pickFolder();
    const note = {
      result: {
        title: name,
        summary: simple ? simple.summary : summary.trim(),
        takeaway: takeaway.trim() || undefined,
        sections: textToSections(simple ? simple.sections : details),
        mentions: lines(mentions),
        keyPoints: lines(points),
        actionItems: lines(actions),
        tags: tagList(tags),
        source: r?.source ?? ("text" as const),
        missing: r?.missing,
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
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <Stack.Screen options={{ title: isNew ? "New note" : "Edit note" }} />
      <KeyboardForm
        contentContainerStyle={{ padding: space(4), paddingBottom: space(12), maxWidth: 760, width: "100%", alignSelf: "center" }}
      >
        <Label text="Title" />
        <TextInput
          value={title}
          onChangeText={(v) => {
            setTitle(v);
            setError("");
          }}
          placeholder={full ? "What is this note about?" : "Title, optional"}
          placeholderTextColor={t.muted}
          style={[...field, { fontSize: 18, fontWeight: "700" }]}
        />
        {error ? <Text style={{ color: t.danger, marginTop: space(1.5) }}>{error}</Text> : null}

        {!full && (
          <>
            <Label text="Note" />
            <TextInput
              value={body}
              onChangeText={(v) => {
                setBody(v);
                setError("");
              }}
              multiline
              autoFocus={isNew}
              accessibilityLabel="Note text"
              placeholder={"Write anything.\n\n# Start a line with # for a heading\nOne item per line"}
              placeholderTextColor={t.muted}
              style={[...area, { minHeight: 220, lineHeight: 24 }]}
            />
            {isNew && !!settings.keys[settings.provider] && (
              <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19, marginTop: space(2) }}>
                Write it rough and tap Tidy with AI. You get a clean note to review, and your own words stay under it.
              </Text>
            )}
          </>
        )}

        {full && (
          <>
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

          </>
        )}

        <Label text="Tags" hint="Split with commas" />
        <TextInput value={tags} onChangeText={setTags} autoCapitalize="none" placeholder="fitness, sleep" placeholderTextColor={t.muted} style={field} />

        {full && item?.kind !== "file" && (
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

        {!full && (
          <Pressable accessibilityRole="button" onPress={openFull} style={{ minHeight: 44, justifyContent: "center", marginTop: space(3) }}>
            <Text style={{ color: t.accent, fontWeight: "700" }}>More boxes: takeaway, key points, to-dos, link</Text>
          </Pressable>
        )}

        <View style={{ flexDirection: "row", gap: space(2), marginTop: space(5) }}>
          {isNew && !full && settings.keys[settings.provider] ? (
            <Button label="Tidy with AI" kind="ghost" icon="sparkles" onPress={tidy} />
          ) : (
            <Button label="Cancel" kind="ghost" onPress={() => router.back()} />
          )}
          <Button label={isNew ? "Save note" : "Save changes"} icon="checkmark" onPress={save} style={{ flex: 1 }} />
        </View>
      </KeyboardForm>
    </View>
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
