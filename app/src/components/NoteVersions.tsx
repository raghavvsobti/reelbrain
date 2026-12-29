import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Animated, BackHandler, Modal, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { pageLinks } from "../page";
import { KeyboardRoom } from "../keyboard";
import { useStore } from "../store";
import { allStyles, findStyle } from "../styles";
import { lift, radius, space, useTheme } from "../theme";
import type { Item } from "../types";
import { Button, Chip, Icon, IconButton, confirmAction, styles, type IconName } from "../ui";
import { Cost } from "./Cost";
import { PageView } from "./PageView";

const PLAIN = "plain";
const IDEAS = ["Make it shorter", "Add more detail", "Use simpler words", "Add a picture", "Add a quiz"];

type Props = {
  item: Item;
  /** Review keeps its save bar in view, so a page there opens full screen on request. */
  review?: boolean;
  onFull?: (full: boolean) => void;
  /** The plain note. */
  children: ReactNode;
};

/** A note with all its versions. A finished page fills the screen, with one floating bar on top of it. */
export function NoteVersions({ item, review = false, onFull, children }: Props) {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const narrow = useWindowDimensions().width < 380;
  const { settings, makePage, removePage, keepPage } = useStore();
  const pages = item.pages ?? {};
  const ids = Object.keys(pages);
  const [picked, setPicked] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"versions" | "change" | "more" | null>(null);
  const [big, setBig] = useState(!review);

  // Open on the first finished version. A page that finishes later never pulls the reader away.
  const first = useRef<string | null>(null);
  if (first.current === null) first.current = ids.find((k) => pages[k].state === "ready") ?? PLAIN;
  const id = picked && (picked === PLAIN || pages[picked]) ? picked : first.current !== PLAIN && !pages[first.current] ? PLAIN : first.current;
  const info = id === PLAIN ? undefined : pages[id];
  const nameOf = (k: string) => (k === PLAIN ? "Plain note" : findStyle(settings, k)?.name ?? pages[k]?.name ?? "this");
  const ready = info?.state === "ready";
  const full = ready && big;

  useEffect(() => onFull?.(full), [full]);
  // The back button leaves full screen first when Review sits underneath.
  useEffect(() => {
    if (!full || !review) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setBig(false);
      return true;
    });
    return () => sub.remove();
  }, [full, review]);

  // The clock hides in full screen, which changes the inset. Keep the first value, so the page never reloads for it.
  const [top] = useState(insets.top);

  const [bar, setBar] = useState(true);
  const slide = useRef(new Animated.Value(0)).current;
  const showBar = bar || !ready;
  useEffect(() => setBar(true), [id, full, info?.version]);
  useEffect(() => {
    Animated.timing(slide, { toValue: showBar ? 0 : 1, duration: 200, useNativeDriver: Platform.OS !== "web" }).start();
  }, [showBar, slide]);

  const make = (styleId: string, ask?: string) => {
    makePage(item.id, styleId, ask);
    setPicked(styleId);
    setSheet(null);
  };
  const wasSmall = useRef(false);
  const closeChange = () => {
    setSheet(null);
    if (wasSmall.current) setBig(false);
    wasSmall.current = false;
  };
  const pick = (k: string) => {
    setPicked(k);
    setSheet(null);
  };
  const leave = () => (review ? setBig(false) : router.canGoBack() ? router.back() : router.replace("/notes"));

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <Stack.Screen options={{ headerShown: !full }} />
      {full && <StatusBar hidden />}

      {!info ? (
        children
      ) : ready ? (
        <PageView
          key={id}
          id={item.id}
          style={id}
          look={info.look}
          version={info.version}
          top={review ? 0 : top}
          links={pageLinks(item.result!, item.kind === "file" ? "" : item.url)}
          onBar={setBar}
          onMissing={() => removePage(item.id, id)}
        />
      ) : (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: space(8), paddingBottom: space(24), gap: space(4) }}>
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
              </Text>
              <Button label="Read the plain note" kind="ghost" onPress={() => pick(PLAIN)} />
            </>
          )}
        </View>
      )}

      <Animated.View
        pointerEvents={showBar ? "box-none" : "none"}
        style={{
          position: "absolute",
          left: space(3),
          right: space(3),
          bottom: space(3) + (review && !full ? 0 : insets.bottom),
          alignItems: "center",
          opacity: slide.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [0, 110] }) }],
        }}
      >
        <View
          style={[
            { flexDirection: "row", alignItems: "center", width: "100%", maxWidth: 460, height: 60, paddingHorizontal: space(2), borderRadius: 30, backgroundColor: t.card, borderWidth: 1, borderColor: t.border },
            lift(t, 2),
          ]}
        >
          {full ? (
            <IconButton name={review ? "contract" : "arrow-back"} label={review ? "Leave full screen" : "Back"} onPress={leave} />
          ) : (
            ready && <IconButton name="expand" label="Full screen" onPress={() => setBig(true)} />
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Versions. You see ${nameOf(id)}`}
            onPress={() => setSheet("versions")}
            style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 6, height: 48, paddingHorizontal: space(2.5), opacity: pressed ? 0.6 : 1 })}
          >
            <Text numberOfLines={1} style={{ flexShrink: 1, color: t.text, fontSize: 16, fontWeight: "700" }}>
              {nameOf(id)}
            </Text>
            <Icon name="chevron-up" size={17} color={t.muted} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={ready ? "Ask AI to change this" : "Choose a note type"}
            onPress={() => {
              // Typing needs the whole screen: the box sits right above the keyboard.
              if (ready && !big) {
                wasSmall.current = true;
                setBig(true);
              }
              setSheet(ready ? "change" : "versions");
            }}
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 7, height: 44, paddingHorizontal: space(4), borderRadius: 22, backgroundColor: t.accent, opacity: pressed ? 0.8 : 1 })}
          >
            <Icon name="sparkles" size={17} color={t.accentText} />
            {!(ready && narrow) && <Text style={{ color: t.accentText, fontSize: 15, fontWeight: "700" }}>{ready ? "Change" : "Note types"}</Text>}
          </Pressable>
          {ready && <IconButton name="ellipsis-vertical" label="More" onPress={() => setSheet("more")} />}
        </View>
      </Animated.View>

      <Sheet open={sheet === "versions"} title="Choose a note type" onClose={() => setSheet(null)}>
        <VersionList item={item} current={id} onPick={pick} onMake={make} onLeave={() => setSheet(null)} />
      </Sheet>
      <Sheet inline open={sheet === "change"} title={`Change ${nameOf(id)}`} onClose={closeChange}>
        <ChangeBox
          onSend={(ask) => {
            make(id, ask);
            closeChange();
          }}
        />
      </Sheet>
      <Sheet open={sheet === "more"} title={nameOf(id)} onClose={() => setSheet(null)}>
        <Cost item={item} />
        <MenuRow icon="refresh" label="Make it again" onPress={() => confirmAction(`Make ${nameOf(id)} again?`, "The AI starts over. The current page goes away.", "Make again", () => make(id))} />
        {findStyle(settings, id) && (
          <MenuRow
            icon="create-outline"
            label="Edit the prompt"
            onPress={() => {
              setSheet(null);
              router.push({ pathname: "/style/[id]", params: { id } });
            }}
          />
        )}
        <MenuRow
          icon="trash-outline"
          label="Remove this version"
          danger
          onPress={() =>
            confirmAction(`Remove ${nameOf(id)}?`, "The plain note and other versions stay.", "Remove", () => {
              removePage(item.id, id);
              pick(PLAIN);
            })
          }
        />
      </Sheet>
    </View>
  );
}

function MenuRow({ icon, label, danger, onPress }: { icon: IconName; label: string; danger?: boolean; onPress: () => void }) {
  const t = useTheme();
  const color = danger ? t.danger : t.text;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space(4), minHeight: 56, opacity: pressed ? 0.6 : 1 })}>
      <Icon name={icon} size={22} color={color} />
      <Text style={{ color, fontSize: 17, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}

/** Every way to read this note. A tap opens a finished one and makes a missing one. */
function VersionList({ item, current, onPick, onMake, onLeave }: { item: Item; current: string; onPick: (id: string) => void; onMake: (id: string) => void; onLeave: () => void }) {
  const t = useTheme();
  const router = useRouter();
  const { settings } = useStore();
  const pages = item.pages ?? {};
  const known = allStyles(settings);
  const edit = (id: string) => {
    onLeave();
    router.push({ pathname: "/style/[id]", params: { id } });
  };
  const rows = [
    { id: PLAIN, name: "Plain note", icon: "document-text-outline", about: "Always here. The full note, no pictures." },
    ...known,
    // Pages whose style is gone from Settings stay readable.
    ...Object.keys(pages).filter((k) => !known.some((s) => s.id === k)).map((k) => ({ id: k, name: pages[k].name, icon: "document-outline", about: "" })),
  ];
  return (
    <>
      {rows.map((s) => {
        const page = pages[s.id];
        const made = s.id === PLAIN || Boolean(page);
        const on = s.id === current;
        const line = !page ? s.about : page.state === "ready" ? "Ready to read" : page.state === "failed" ? "Did not work. Tap to see why." : "The AI is on it";
        return (
          <View key={s.id} style={{ flexDirection: "row", alignItems: "center", marginHorizontal: -space(2), paddingHorizontal: space(2), borderRadius: radius.md, backgroundColor: on ? t.soft : "transparent" }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${made ? "Read" : "Make"} ${s.name}`}
              accessibilityState={{ selected: on }}
              onPress={() => (made ? onPick(s.id) : onMake(s.id))}
              style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: space(3), paddingVertical: space(2.5), opacity: pressed ? 0.6 : 1 })}
            >
              <View style={{ width: 42, height: 42, borderRadius: radius.sm, backgroundColor: made ? t.accent : t.sub, alignItems: "center", justifyContent: "center" }}>
                <Icon name={s.icon as IconName} size={21} color={made ? t.accentText : t.muted} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontSize: 16, fontWeight: "700" }}>{s.name}</Text>
                {line ? <Text style={{ color: t.muted, lineHeight: 19 }}>{line}</Text> : null}
              </View>
              {on ? <Icon name="checkmark" size={22} color={t.accent} /> : made ? null : <Text style={{ color: t.accent, fontSize: 15, fontWeight: "700" }}>Make</Text>}
            </Pressable>
            {known.some((k) => k.id === s.id) && <IconButton name="create-outline" label={`Edit the ${s.name} prompt`} onPress={() => edit(s.id)} color={t.muted} />}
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

/** A panel from the bottom. inline: part of the screen, not a pop-up window. Android tells only the screen about the keyboard. */
function Sheet({ open, title, onClose, children, inline }: { inline?: boolean; open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [shown, setShown] = useState(open);
  useEffect(() => setShown(open), [open]);
  // A pop-up window does the back button itself. An inline sheet has to ask for it.
  useEffect(() => {
    if (!inline || !shown) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [inline, shown, onClose]);
  if (!shown) return null;
  const sheet = (
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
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
      </View>
  );
  if (inline)
    return (
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
        <KeyboardRoom inset>{sheet}</KeyboardRoom>
      </View>
    );
  return (
    <Modal transparent visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      {sheet}
    </Modal>
  );
}
