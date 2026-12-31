import { playStore } from "../../src/play";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { PROVIDERS, PROVIDER_IDS, listModels, pickModel } from "../../src/providers";
import { COST_NOTE } from "../../src/components/Cost";
import { money, tokens } from "../../src/cost";
import { KeyboardForm } from "../../src/keyboard";
import { useStore } from "../../src/store";
import { allStyles, autoStyles } from "../../src/styles";
import { pageMaker } from "../../src/summarize";
import { space, useTheme } from "../../src/theme";
import type { ProviderId, Settings as SettingsData, ThemeMode } from "../../src/types";
import { Button, Chip, styles, Icon, IconButton, type IconName } from "../../src/ui";

const THEMES: { id: ThemeMode; label: string; icon: IconName }[] = [
  { id: "system", label: "Phone", icon: "phone-portrait-outline" },
  { id: "light", label: "Light", icon: "sunny-outline" },
  { id: "dark", label: "Dark", icon: "moon-outline" },
];

export default function Settings() {
  const t = useTheme();
  const { settings, updateSettings, saveProviderSettings, loaded, spent } = useStore();
  const router = useRouter();

  // Drafts. Nothing is stored until Save.
  const [provider, setProvider] = useState<ProviderId>(settings.provider);
  const [keys, setKeys] = useState<SettingsData["keys"]>(settings.keys);
  const [models, setModels] = useState<SettingsData["models"]>(settings.models);
  const [lists, setLists] = useState<Record<ProviderId, string[]>>(
    () => Object.fromEntries(PROVIDER_IDS.map((id) => [id, PROVIDERS[id].builtInModels])) as Record<ProviderId, string[]>,
  );
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (loaded) { setProvider(settings.provider); setKeys(settings.keys); setModels(settings.models); } }, [loaded]);

  const info = PROVIDERS[provider];
  const model = models[provider] || info.defaultModel;
  const options = lists[provider].includes(model) ? lists[provider] : [model, ...lists[provider]];

  const pickProvider = (id: ProviderId) => {
    setProvider(id);
    setOpen(false);
    setNote(null);
  };

  const refresh = async () => {
    const k = keys[provider].trim();
    if (!k) {
      setNote("Paste your key above first.");
      return;
    }
    setLoading(true);
    try {
      const names = await listModels(provider, k);
      if (names.length) {
        setLists((l) => ({ ...l, [provider]: names }));
        // Switch to a model this key can use when the saved one is not in the list.
        if (!names.includes(model)) setModels((m) => ({ ...m, [provider]: pickModel(info, names) }));
        setNote(`${names.length} models from ${info.short}.`);
      } else {
        setNote(`${info.short} sent no models. Using the built-in list.`);
      }
    } catch (e) {
      setNote(`Could not load models (${e instanceof Error ? e.message : "error"}). Check your key.`);
    } finally {
      setLoading(false);
    }
  };

  const save = async () => {
    if (!loaded || saving) return;
    setSaving(true);
    try {
      await saveProviderSettings({
        provider,
        keys: Object.fromEntries(PROVIDER_IDS.map((id) => [id, keys[id].trim()])) as SettingsData["keys"],
        models: Object.fromEntries(
          PROVIDER_IDS.map((id) => [id, models[id].trim() || PROVIDERS[id].defaultModel]),
        ) as SettingsData["models"],
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 1800);
    } catch {
      setSaved(false);
      setNote("Could not securely save the provider keys. Try again; previous saved settings are unchanged.");
      Alert.alert("Could not save", "Provider settings were not changed. Try saving again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardForm style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space(4), paddingBottom: space(12) }}>
      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
        <Text style={{ color: t.text, fontSize: 17, fontWeight: "800", marginBottom: space(3) }}>Theme</Text>
        <View accessibilityRole="radiogroup" style={{ flexDirection: "row", gap: 4, padding: 4, borderRadius: 16, backgroundColor: t.sub }}>
          {THEMES.map(({ id, label, icon }) => {
            const on = (settings.theme ?? "system") === id;
            return (
              <Pressable
                key={id}
                accessibilityRole="radio"
                accessibilityLabel={`${label} theme`}
                accessibilityState={{ checked: on }}
                onPress={() => updateSettings({ theme: id })}
                style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, minHeight: 46, borderRadius: 12, backgroundColor: on ? t.accent : "transparent" }}
              >
                <Icon name={icon} size={17} color={on ? t.accentText : t.muted} />
                <Text style={{ color: on ? t.accentText : t.text, fontWeight: "700", fontSize: 15 }}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
        <Text style={{ color: t.text, fontSize: 17, fontWeight: "800", marginBottom: space(3) }}>Provider</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {PROVIDER_IDS.map((id) => (
            <Chip key={id} label={PROVIDERS[id].name + (PROVIDERS[id].free ? "" : " (paid)")} active={provider === id} onPress={() => pickProvider(id)} />
          ))}
        </View>
        <Text style={{ color: t.muted, lineHeight: 21 }}>{info.blurb}</Text>
      </View>

      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
        <Text style={{ color: t.text, fontSize: 17, fontWeight: "800", marginBottom: space(2) }}>
          {info.short} API key
        </Text>
        <Text style={{ color: t.muted, lineHeight: 21, marginBottom: space(3) }}>
          {info.free ? "Free tier. " : "Paid. Needs prepaid credit. "}The key stays on this phone.
        </Text>
        {info.steps.map((step, i) => (
          <View key={step} style={{ flexDirection: "row", marginBottom: space(2) }}>
            <Text style={{ color: t.accent, fontWeight: "800", width: 22 }}>{i + 1}</Text>
            <Text style={{ color: t.text, lineHeight: 22, flex: 1 }}>{step}</Text>
          </View>
        ))}
        <Button
          label={info.openLabel}
          kind="ghost"
          onPress={() => Linking.openURL(info.keyUrl)}
          style={{ marginVertical: space(3) }}
        />
        <TextInput
          value={keys[provider]}
          onChangeText={(v) => setKeys((k) => ({ ...k, [provider]: v }))}
          placeholder={info.keyPlaceholder}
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
          Reelbrain retries a busy model, then switches to {info.fallbackModels.join(" or ")}. Pick another here if one
          keeps failing.
        </Text>
        <Pressable
          accessibilityRole="combobox"
          onPress={() => setOpen((o) => !o)}
          style={[styles.input, { borderColor: t.border, flexDirection: "row", alignItems: "center", backgroundColor: t.card }]}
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
                      setModels((all) => ({ ...all, [provider]: m }));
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
                    <Text style={{ color: selected ? t.accent : t.text, fontWeight: selected ? "700" : "400" }}>{m}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}
        <Text style={{ color: t.muted, fontSize: 13, marginTop: space(2) }}>
          {note ?? `Built-in list. Paste your key, then tap Refresh for the full ${info.short} list.`}
        </Text>
        <Button
          label={loading ? "Loading…" : "Refresh list"}
          kind="ghost"
          onPress={refresh}
          disabled={loading}
          style={{ marginTop: space(3) }}
        />
      </View>

      <Text style={{ color: t.muted, lineHeight: 21, marginBottom: space(3) }}>
        AI requests send selected content to the configured provider. When a model cannot read media, a different configured provider may receive the actual clip, images, or audio, and the summarizer receives the extracted notes. Provider retention, training and billing depend on your account and terms. Manual notes do not require an AI key. Only share material you have permission to process.
        {playStore ? " Provider keys are stored in the Android credential store. ReelBrain disables standard Android cloud backup and excludes app data from device transfer; save important notes before clearing data or uninstalling." : ""}
      </Text>
      <Button label={saving ? "Saving…" : saved ? "Saved ✓" : "Save"} onPress={save} disabled={!loaded || saving} />

      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border, marginTop: space(4) }]}>
        <Text style={{ color: t.text, fontSize: 17, fontWeight: "800", marginBottom: space(2) }}>Note types</Text>
        <Text style={{ color: t.muted, lineHeight: 21, marginBottom: space(2) }}>
          {playStore ? "Every note starts plain. Open it to request another type; Play requires approval before sending a note to AI. Tap the pencil to change a prompt." : "Every note starts as a plain note. Open it to pick another type. Tick a type here to make it for every new note, at one more AI request each. Tap the pencil to change a prompt."}
        </Text>
        {allStyles(settings).map((s) => {
          const on = !playStore && autoStyles(settings).includes(s.id);
          return (
            <View key={s.id} style={{ flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderColor: t.border }}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`Make ${s.name} for every new note`}
                disabled={playStore}
                onPress={() => updateSettings({ autoStyles: on ? autoStyles(settings).filter((x) => x !== s.id) : [...autoStyles(settings), s.id] })}
                style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: space(3), minHeight: 52 }}
              >
                <Icon name={on ? "checkbox" : "square-outline"} size={22} color={on ? t.accent : t.muted} />
                <Text style={{ color: t.text, fontSize: 16, fontWeight: "600", flex: 1 }}>{s.name}</Text>
              </Pressable>
              <IconButton name="create-outline" label={`Edit the ${s.name} prompt`} color={t.muted} onPress={() => router.push({ pathname: "/style/[id]", params: { id: s.id } })} />
            </View>
          );
        })}
        <Button
          label="Make your own style"
          kind="ghost"
          icon="add"
          onPress={() => router.push({ pathname: "/style/[id]", params: { id: "new" } })}
          style={{ marginVertical: space(3) }}
        />
        {PROVIDER_IDS.some((id) => id !== settings.provider && settings.keys[id]) && (
          <>
            <Text style={{ color: t.text, fontWeight: "700", marginTop: space(2), marginBottom: space(2) }}>Which AI makes them</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
              {PROVIDER_IDS.filter((id) => settings.keys[id]).map((id) => (
                <Chip
                  key={id}
                  label={PROVIDERS[id].short}
                  active={pageMaker(settings).id === id}
                  onPress={() => updateSettings({ pageProvider: id === settings.provider ? undefined : id })}
                />
              ))}
            </View>
          </>
        )}
      </View>

      {!playStore && Platform.OS !== "web" && (
        <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border, marginTop: space(4) }]}>
          <Text style={{ color: t.text, fontSize: 17, fontWeight: "800", marginBottom: space(2) }}>Instagram</Text>
          <Text style={{ color: settings.instagramLoggedIn ? t.ok : t.muted, lineHeight: 21, marginBottom: space(3) }}>
            {settings.instagramLoggedIn
              ? "Logged in. Reelbrain opens Reels as you, so it sees what you see."
              : "Instagram hides most Reels and slides from visitors without a login. Log in once and Reelbrain opens Reels as you. Your password goes to Instagram only. The login stays on this phone."}
          </Text>
          <Button
            label={settings.instagramLoggedIn ? "Open Instagram (log out there)" : "Log in to Instagram"}
            kind="ghost"
            onPress={() => router.push("/instagram-login")}
          />
          <Text style={{ color: t.muted, fontSize: 13, marginTop: space(2), lineHeight: 19 }}>
            Instagram restricts automated access. Only use media and accounts you are authorized to access.
          </Text>
        </View>
      )}

      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border, marginTop: space(4) }]}>
        <Text style={{ color: t.text, fontSize: 17, fontWeight: "800", marginBottom: space(2) }}>AI cost so far</Text>
        {spent ? (
          <>
            <Text style={{ color: t.text, fontSize: 28, fontWeight: "800", letterSpacing: -0.5 }}>{money(spent)}</Text>
            <Text style={{ color: t.muted, lineHeight: 21, marginTop: 2 }}>
              {tokens(spent.input + spent.output)} tokens in {spent.calls} {spent.calls === 1 ? "request" : "requests"}
            </Text>
          </>
        ) : (
          <Text style={{ color: t.muted, lineHeight: 21 }}>Nothing yet. The count starts with your next note.</Text>
        )}
        <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19, marginTop: space(2) }}>{COST_NOTE}</Text>
      </View>

      <Text style={{ color: t.muted, marginTop: space(6), lineHeight: 20, fontSize: 13 }}>
        Free tiers have daily limits. Personal use stays well under them. Notes live on this device only.
      </Text>
    </KeyboardForm>
  );
}
