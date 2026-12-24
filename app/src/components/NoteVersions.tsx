import { useRouter } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { pageLinks } from "../page";
import { useStore } from "../store";
import { allStyles, findStyle } from "../styles";
import { radius, space, useTheme } from "../theme";
import type { Item } from "../types";
import { Button, Chip, Icon, IconButton, confirmAction, styles, type IconName } from "../ui";
import { PageView } from "./PageView";

const PLAIN = "plain";
const IDEAS = ["Make it shorter", "Add more detail", "Use simpler words", "Add a picture", "Add a quiz"];

/** A note with all its versions: a row to switch between them, a menu to make more, and a box to ask for changes. */
export function NoteVersions({ item, children }: { item: Item; children: ReactNode }) {
  const t = useTheme();
  const { settings, makePage, removePage, keepPage } = useStore();
  const pages = item.pages ?? {};
  const ids = Object.keys(pages);
  const [picked, setPicked] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"new" | "change" | null>(null);

  // Open on the first finished version. A page that finishes later never pulls the reader away.
  const first = useRef<string | null>(null);
  if (first.current === null) first.current = ids.find((k) => pages[k].state === "ready") ?? PLAIN;
  const id = picked && (picked === PLAIN || pages[picked]) ? picked : first.current !== PLAIN && !pages[first.current] ? PLAIN : first.current;
  const info = id === PLAIN ? undefined : pages[id];
  const nameOf = (k: string) => findStyle(settings, k)?.name ?? pages[k].name;

  // Keep the open version in sight in the row.
  const row = useRef<ComponentRef<typeof ScrollView>>(null);
  const spots = useRef<Record<string, number>>({});
  const show = (k: string) => row.current?.scrollTo({ x: Math.max(0, (spots.current[k] ?? 0) - space(4)), animated: true });
  useEffect(() => show(id), [id]);

  const make = (styleId: string, ask?: string) => {
    makePage(item.id, styleId, ask);
    setPicked(styleId);
    setSheet(null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: space(4), paddingBottom: space(1) }}>
        <ScrollView ref={row} horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ alignItems: "center", paddingRight: space(2) }}>
          <Chip label="Plain note" active={id === PLAIN} onPress={() => setPicked(PLAIN)} />
          {ids.map((k) => (
            <View
              key={k}
              onLayout={(e) => {
                spots.current[k] = e.nativeEvent.layout.x;
                if (k === id) show(k);
              }}
            >
            <Chip
              label={nameOf(k) + (pages[k].state === "failed" ? " (failed)" : pages[k].state === "ready" ? "" : " …")}
              active={id === k}
              onPress={() => setPicked(k)}
            />
            </View>
          ))}
        </ScrollView>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Make a new version"
          onPress={() => setSheet("new")}
          style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44, paddingHorizontal: space(3), marginBottom: space(2) }}
        >
          <Icon name="add-circle" size={20} color={t.accent} />
          <Text style={{ color: t.accent, fontWeight: "800" }}>Version</Text>
        </Pressable>
      </View>

      {!info ? (
        children
      ) : info.state === "ready" ? (
        <>
          <PageView
            key={id}
            id={item.id}
            style={id}
            look={info.look}
            version={info.version}
            links={pageLinks(item.result!, item.kind === "file" ? "" : item.url)}
            onMissing={() => removePage(item.id, id)}
          />
          <View style={{ flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderColor: t.border, backgroundColor: t.card, paddingHorizontal: space(2) }}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setSheet("change")}
              style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: space(2), minHeight: 50, paddingHorizontal: space(2) }}
            >
              <Icon name="sparkles" size={18} color={t.accent} />
              <Text style={{ color: t.text, fontWeight: "700" }}>Ask AI to change this</Text>
            </Pressable>
            <IconButton name="refresh" label="Make this version again" onPress={() => confirmAction(`Make ${nameOf(id)} again?`, "The AI starts over. The current page goes away.", "Make again", () => make(id))} />
            <IconButton
              name="close"
              label="Remove this version"
              onPress={() =>
                confirmAction(`Remove ${nameOf(id)}?`, "The plain note and other versions stay.", "Remove", () => {
                  removePage(item.id, id);
                  setPicked(PLAIN);
                })
              }
            />
          </View>
        </>
      ) : (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: space(8), gap: space(4) }}>
          {info.state === "failed" ? (
            <>
              <Icon name="alert-circle" size={34} color={t.danger} />
              <Text style={{ color: t.text, textAlign: "center", lineHeight: 22 }}>
                {nameOf(id)} did not get made. {info.error}
              </Text>
              <Button label="Try again" icon="refresh" onPress={() => make(id, info.ask)} />
              {info.version > 0 && <Button label="Show the page from before" kind="ghost" onPress={() => keepPage(item.id, id)} />}
            </>
          ) : (
            <>
              <ActivityIndicator size="large" color={t.accent} />
              <Text style={{ color: t.text, textAlign: "center", lineHeight: 22 }}>
                {info.ask ? `Changing the page: ${info.ask}` : `The AI is making ${nameOf(id)}.`}
                {"\n"}Read the plain note while you wait.
              </Text>
            </>
          )}
        </View>
      )}

      <Sheet open={sheet === "new"} title="Make a new version" onClose={() => setSheet(null)}>
        <StyleList item={item} onPick={make} onLeave={() => setSheet(null)} />
      </Sheet>
      <Sheet open={sheet === "change"} title={`Change ${info ? nameOf(id) : "this"}`} onClose={() => setSheet(null)}>
        <ChangeBox onSend={(ask) => make(id, ask)} />
      </Sheet>
    </View>
  );
}

function StyleList({ item, onPick, onLeave }: { item: Item; onPick: (id: string) => void; onLeave: () => void }) {
  const t = useTheme();
  const router = useRouter();
  const { settings } = useStore();
  const edit = (id: string) => {
    onLeave();
    router.push({ pathname: "/style/[id]", params: { id } });
  };
  return (
    <>
      {allStyles(settings).map((s) => {
        const has = item.pages?.[s.id];
        return (
          <View key={s.id} style={{ flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderColor: t.border }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Make ${s.name}`}
              onPress={() =>
                has ? confirmAction(`Make ${s.name} again?`, "The current page goes away.", "Make again", () => onPick(s.id)) : onPick(s.id)
              }
              style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: space(3), paddingVertical: space(3), opacity: pressed ? 0.6 : 1 })}
            >
              <View style={{ width: 42, height: 42, borderRadius: radius.sm, backgroundColor: t.soft, alignItems: "center", justifyContent: "center" }}>
                <Icon name={s.icon as IconName} size={21} color={t.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontSize: 16, fontWeight: "700" }}>{s.name}</Text>
                <Text style={{ color: t.muted, lineHeight: 19 }}>{has ? "Already made. Tap to make it again." : s.about}</Text>
              </View>
            </Pressable>
            <IconButton name="create-outline" label={`Edit the ${s.name} prompt`} onPress={() => edit(s.id)} color={t.muted} />
          </View>
        );
      })}
      <Button label="Make your own style" kind="ghost" icon="add" onPress={() => edit("new")} style={{ marginTop: space(4) }} />
    </>
  );
}

function ChangeBox({ onSend }: { onSend: (ask: string) => void }) {
  const t = useTheme();
  const [text, setText] = useState("");
  return (
    <>
      <TextInput
        autoFocus
        multiline
        value={text}
        onChangeText={setText}
        placeholder="What should change?"
        placeholderTextColor={t.muted}
        style={[styles.input, { color: t.text, borderColor: t.border, minHeight: 90, textAlignVertical: "top", marginBottom: space(3) }]}
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {IDEAS.map((x) => (
          <Chip key={x} label={x} active={text === x} onPress={() => setText(x)} />
        ))}
      </View>
      <Button label="Change it" icon="sparkles" onPress={() => onSend(text)} disabled={!text.trim()} style={{ marginTop: space(2) }} />
    </>
  );
}

function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [shown, setShown] = useState(open);
  useEffect(() => setShown(open), [open]);
  if (!shown) return null;
  return (
    <Modal transparent visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === "web" ? undefined : "padding"} style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,.45)" }} />
        <View style={{ maxHeight: "86%", width: "100%", maxWidth: 640, alignSelf: "center", backgroundColor: t.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: space(4) }}>
          <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: space(5) }}>
            <Text style={{ flex: 1, color: t.text, fontSize: 21, fontWeight: "800" }}>{title}</Text>
            <IconButton name="close" label="Close" onPress={onClose} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space(5), paddingTop: space(2), paddingBottom: space(6) + insets.bottom }}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
