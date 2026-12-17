import { useState } from "react";
import { Linking, ScrollView, Text, TextInput, View } from "react-native";
import { useStore } from "../../src/store";
import { space, useTheme } from "../../src/theme";
import { DEFAULT_MODEL } from "../../src/types";
import { Button, styles } from "../../src/ui";

export default function Settings() {
  const t = useTheme();
  const { settings, updateSettings } = useStore();
  const [key, setKey] = useState(settings.apiKey);
  const [model, setModel] = useState(settings.model);
  const [saved, setSaved] = useState(false);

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
          Leave this alone unless Google renames its models. Default: {DEFAULT_MODEL}
        </Text>
        <TextInput
          value={model}
          onChangeText={setModel}
          autoCapitalize="none"
          autoCorrect={false}
          style={[styles.input, { color: t.text, borderColor: t.border }]}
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
