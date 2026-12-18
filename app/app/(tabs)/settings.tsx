import { useState } from "react";
import { Linking, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useStore } from "../../src/store";
import { space, useTheme } from "../../src/theme";
import { DEFAULT_MODEL } from "../../src/types";
import { Button, styles } from "../../src/ui";

const FALLBACK_MODELS = [DEFAULT_MODEL, "gemini-flash-lite-latest", "gemini-pro-latest"];

export default function Settings() {
  const t = useTheme();
  const { settings, updateSettings } = useStore();
  const [key, setKey] = useState(settings.apiKey);
  const [model, setModel] = useState(settings.model);
  const [saved, setSaved] = useState(false);
  const [models, setModels] = useState<string[]>(FALLBACK_MODELS);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState("Built-in list. Paste your key, then tap Refresh for Google's full list.");

  const refresh = async () => {
    const k = key.trim();
    if (!k) {
      setNote("Paste your key above first.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=100", {
        headers: { "x-goog-api-key": k },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const names: string[] = (data.models ?? [])
        .filter(
          (m: { name: string; supportedGenerationMethods?: string[] }) =>
            m.name.includes("gemini") && m.supportedGenerationMethods?.includes("generateContent"),
        )
        .map((m: { name: string }) => m.name.replace(/^models\//, ""))
        .sort();
      if (names.length) {
        setModels(names);
        setNote(`${names.length} Gemini models from Google.`);
      } else {
        setNote("Google sent no models. Using the built-in list.");
      }
    } catch (e) {
      setNote(`Could not load models (${e instanceof Error ? e.message : "error"}). Using the built-in list.`);
    } finally {
      setLoading(false);
    }
  };

  const options = models.includes(model) ? models : [model, ...models];

  const save = () => {
    updateSettings({ apiKey: key.trim(), model: model.trim() || DEFAULT_MODEL });
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  };

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space(4), paddingBottom: space(12) }}>
      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
        <Text style={{ color: t.text, fontSize: 17, fontWeight: "800", marginBottom: space(2) }}>
          Gemini API key
        </Text>
        <Text style={{ color: t.muted, lineHeight: 21, marginBottom: space(3) }}>
          Recap uses Google's free Gemini tier to watch each video. Your key stays on this phone.
          No card needed.
        </Text>
        <Text style={{ color: t.text, lineHeight: 22, marginBottom: space(3) }}>
          1. Open Google AI Studio and sign in.{"\n"}2. Tap Create API key.{"\n"}3. Copy it and paste it below.
        </Text>
        <Button
          label="Open Google AI Studio"
          kind="ghost"
          onPress={() => Linking.openURL("https://aistudio.google.com/apikey")}
          style={{ marginBottom: space(3) }}
        />
        <TextInput
          value={key}
          onChangeText={setKey}
          placeholder="AIza…"
          placeholderTextColor={t.muted}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
          style={[styles.input, { color: t.text, borderColor: t.border }]}
        />
      </View>

      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
        <Text style={{ color: t.text, fontSize: 17, fontWeight: "800", marginBottom: space(2) }}>Model</Text>
        <Text style={{ color: t.muted, lineHeight: 21, marginBottom: space(3) }}>
          If one model returns 503 or runs out of quota, pick another here.
        </Text>
        <Pressable
          accessibilityRole="combobox"
          onPress={() => setOpen((o) => !o)}
          style={[
            styles.input,
            { borderColor: t.border, flexDirection: "row", alignItems: "center", backgroundColor: t.card },
          ]}
        >
          <Text style={{ color: t.text, fontSize: 16, flex: 1 }} numberOfLines={1}>
            {model}
          </Text>
          <Text style={{ color: t.muted }}>{open ? "▲" : "▼"}</Text>
        </Pressable>
        {open && (
          <View style={{ marginTop: space(2), borderWidth: 1, borderColor: t.border, borderRadius: 14, overflow: "hidden" }}>
            <ScrollView style={{ maxHeight: 280 }} nestedScrollEnabled>
              {options.map((m) => {
                const selected = m === model;
                return (
                  <Pressable
                    key={m}
                    onPress={() => {
                      setModel(m);
                      setOpen(false);
                    }}
                    style={{
                      paddingVertical: space(3),
                      paddingHorizontal: space(4),
                      backgroundColor: selected ? t.soft : t.card,
                      borderBottomWidth: 1,
                      borderColor: t.border,
                    }}
                  >
                    <Text style={{ color: selected ? t.accent : t.text, fontWeight: selected ? "700" : "400" }}>
                      {m}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}
        <Text style={{ color: t.muted, fontSize: 13, marginTop: space(2) }}>{note}</Text>
        <Button
          label={loading ? "Loading…" : "Refresh list"}
          kind="ghost"
          onPress={refresh}
          disabled={loading}
          style={{ marginTop: space(3) }}
        />
      </View>

      <Button label={saved ? "Saved ✓" : "Save"} onPress={save} />

      <Text style={{ color: t.muted, marginTop: space(6), lineHeight: 20, fontSize: 13 }}>
        Free tier limits apply per day. Personal use stays well under them. Notes live on this
        device only.
      </Text>
    </ScrollView>
  );
}
