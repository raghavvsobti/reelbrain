import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { KeyboardForm } from "../../src/keyboard";
import { useStore } from "../../src/store";
import { DEFAULT_STYLES, LOOKS, findStyle, isBuiltIn } from "../../src/styles";
import { isNetworkError } from "../../src/retry";
import { SummarizeError, improvePrompt } from "../../src/summarize";
import { space, useTheme } from "../../src/theme";
import type { NoteStyle } from "../../src/types";
import { Button, Chip, confirmAction, styles } from "../../src/ui";

const STARTER = `Make a page for [who reads it].
Start with [what they need first].
Use [steps, tick lists, big numbers, flip cards, a table, a quiz].
Leave out [what they do not need].`;

/** Edits a style's prompt, or makes a new style. The AI rewrites the prompt on request. */
export default function EditStyle() {
  // The form copies the style once, when it opens, so the saved styles have to be there first.
  return useStore().loaded ? <Editor /> : null;
}

function Editor() {
  const t = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { settings, saveStyle, dropStyle, book } = useStore();
  const isNew = id === "new";
  const from = isNew ? undefined : findStyle(settings, id);
  const original = DEFAULT_STYLES.find((d) => d.id === id);

  const [name, setName] = useState(from?.name ?? "");
  const [prompt, setPrompt] = useState(from?.prompt ?? STARTER);
  const [look, setLook] = useState<NoteStyle["look"]>(from?.look ?? "clean");
  const [wish, setWish] = useState("");
  const [before, setBefore] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const improve = async () => {
    setBusy(true);
    setError("");
    try {
      const better = await improvePrompt(name, prompt, wish, settings, book);
      setBefore(prompt);
      setPrompt(better);
      setWish("");
    } catch (e) {
      setError(e instanceof SummarizeError ? e.message : isNetworkError(e) ? "No internet connection." : "The AI did not answer. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    if (!name.trim()) return setError("Give the style a name.");
    if (!prompt.trim()) return setError("Write a prompt first.");
    const first = prompt.trim().split("\n")[0];
    saveStyle({
      id: from?.id ?? `s${Date.now().toString(36)}`,
      name: name.trim(),
      about: original && prompt.trim() === original.prompt ? original.about : (first.length > 70 ? first.slice(0, 68).trimEnd() + "…" : first),
      icon: from?.icon ?? "star",
      look,
      prompt: prompt.trim(),
    });
    router.back();
  };

  const reset = () => {
    if (original)
      confirmAction("Go back to the original?", "Your changes to this style go away.", "Reset", () => {
        dropStyle(original.id);
        router.back();
      });
    else if (from)
      confirmAction("Delete this style?", "Pages you already made with it stay.", "Delete", () => {
        dropStyle(from.id);
        router.back();
      });
  };

  const label = (text: string) => <Text style={{ color: t.text, fontWeight: "800", marginTop: space(5), marginBottom: space(2) }}>{text}</Text>;
  const field = [styles.input, { color: t.text, borderColor: t.border, backgroundColor: t.card }];
  const edited = !!original && !!settings.styleEdits?.[original.id];

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <Stack.Screen options={{ title: isNew ? "New style" : "Edit style" }} />
      <KeyboardForm contentContainerStyle={{ padding: space(4), paddingBottom: space(12), maxWidth: 760, width: "100%", alignSelf: "center" }}>
        <Text style={{ color: t.muted, lineHeight: 21 }}>
          The prompt tells the AI how to write this version. Reelbrain adds the rules that keep your facts exact and the page working.
        </Text>
        {label("Name")}
        <TextInput value={name} onChangeText={setName} placeholder="Weekend cook" placeholderTextColor={t.muted} style={field} />
        {label("Prompt")}
        <TextInput
          accessibilityLabel="Prompt"
          value={prompt}
          onChangeText={setPrompt}
          editable={!busy}
          multiline
          placeholder="Tell the AI who it is for and what to include"
          placeholderTextColor={t.muted}
          style={[...field, { minHeight: 210, textAlignVertical: "top", lineHeight: 22, opacity: busy ? 0.5 : 1 }]}
        />
        <View style={{ backgroundColor: t.soft, borderRadius: 18, padding: space(4), marginTop: space(3), gap: space(3) }}>
          <Text style={{ color: t.text, fontWeight: "800" }}>Let the AI improve this prompt</Text>
          <TextInput
            value={wish}
            onChangeText={setWish}
            placeholder="Optional: what do you want more or less of?"
            placeholderTextColor={t.muted}
            style={field}
          />
          <View style={{ flexDirection: "row", gap: space(2) }}>
            <Button label={busy ? "Improving…" : "Make it better"} icon="sparkles" onPress={improve} disabled={busy} style={{ flex: 1 }} />
            {before !== null && !busy && (
              <Button
                label="Undo"
                kind="ghost"
                onPress={() => {
                  setPrompt(before);
                  setBefore(null);
                }}
              />
            )}
          </View>
        </View>
        {label("Look")}
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {LOOKS.map((l) => (
            <Chip key={l.id} label={l.name} active={look === l.id} onPress={() => setLook(l.id)} />
          ))}
        </View>
        {error ? <Text style={{ color: t.danger, marginTop: space(3), lineHeight: 21 }}>{error}</Text> : null}
        <Button label="Save style" icon="checkmark" onPress={save} disabled={busy} style={{ marginTop: space(5) }} />
        {(edited || (from && !isBuiltIn(from.id))) && (
          <Button label={original ? "Reset to original" : "Delete style"} kind="danger" onPress={reset} style={{ marginTop: space(3) }} />
        )}
      </KeyboardForm>
    </View>
  );
}
