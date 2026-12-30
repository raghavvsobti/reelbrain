import { playStore } from "../../src/play";
import * as Clipboard from "expo-clipboard";
import * as DocumentPicker from "expo-document-picker";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Platform, Pressable, Text, TextInput, View } from "react-native";
import { askForNotifications } from "../../src/background";
import { AUTO_RETRY_MINUTES, useStore } from "../../src/store";
import { costLine } from "../../src/components/Cost";
import { lift, space, useTheme } from "../../src/theme";
import { PROVIDERS } from "../../src/providers";
import { Button, Empty, Icon, Pill, SourceBadge, autoRetryLabel, statusLabel, styles, type IconName } from "../../src/ui";
import type { Item } from "../../src/types";

export default function Inbox() {
  const t = useTheme();
  const router = useRouter();
  const { items, addShared, addFile, addPictures, retry, retryFailed, remove, settings } = useStore();
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  // Ask once, here, so the share screen never shows a system dialog.
  useEffect(() => {
    askForNotifications();
  }, []);

  const inbox = items.filter((i) => i.status !== "saved");
  const ready = inbox.filter((i) => i.status === "ready").length;
  const failed = inbox.filter((i) => i.status === "failed").length;
  const busy = inbox.filter((i) => i.status === "processing" || (!playStore && i.status === "pending")).length;

  const add = async (value?: string) => {
    const input = value ?? text;
    const res = addShared(input);
    setMsg(res.reason ?? (res.ok ? "Added." : null));
    if (res.ok) setText("");
  };

  const pickVideo = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: "video/*",
      multiple: true,
      copyToCacheDirectory: true,
    });
    if (res.canceled) return;
    const results = await Promise.all(
      res.assets.map((a) => addFile({ uri: a.uri, name: a.name, mime: a.mimeType, size: a.size })),
    );
    const added = results.filter((r) => r.ok).length;
    setMsg(added ? `${added} ${added === 1 ? "video" : "videos"} added.` : (results[0]?.reason ?? "Nothing added."));
  };

  const pickPictures = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: "image/*", multiple: true, copyToCacheDirectory: true });
    if (res.canceled) return;
    setMsg("Adding the pictures…");
    // Pickers hand files back in any order. Screenshots carry the time in their name, so sorting puts slides in order.
    const files = [...res.assets].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const added = await addPictures(files.map((a) => ({ uri: a.uri, name: a.name, mime: a.mimeType })));
    setMsg(added.reason ?? `Added. ${files.length === 1 ? "The picture becomes" : `${files.length} pictures become`} one note.`);
  };

  const paste = async () => {
    const clip = await Clipboard.getStringAsync();
    if (clip) add(clip);
    else setMsg("Clipboard is empty.");
  };

  return (
    <FlatList
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={{ padding: space(4), paddingBottom: space(10), maxWidth: 760, width: "100%", alignSelf: "center" }}
      data={inbox}
      keyExtractor={(i) => i.id}
      ListHeaderComponent={
        <View style={{ marginBottom: space(4) }}>
          {!settings.keys[settings.provider] && (
            <Pressable
              onPress={() => router.push("/settings")}
              style={[styles.card, { borderColor: t.accent, backgroundColor: t.soft }]}
            >
              <Text style={{ color: t.text, fontWeight: "700", marginBottom: space(1) }}>
                One step left: add your {PROVIDERS[settings.provider].free ? "free " : ""}{PROVIDERS[settings.provider].short} key
              </Text>
              <Text style={{ color: t.muted }}>Tap here. It takes one minute.</Text>
            </Pressable>
          )}

          {/* Add a link, files, or words */}
          <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border, padding: space(3) }, lift(t)]}>
            <View style={{ flexDirection: "row", gap: space(2) }}>
              <TextInput
                value={text}
                onChangeText={setText}
                onSubmitEditing={() => add()}
                placeholder="Paste a link or text"
                placeholderTextColor={t.muted}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="go"
                style={[styles.input, { flex: 1, minWidth: 0, color: t.text, borderColor: t.border, backgroundColor: t.sub }]}
              />
              {text ? (
                <Button label="Add" onPress={() => add()} />
              ) : (
                <Button label="Paste" kind="ghost" icon="clipboard-outline" onPress={paste} />
              )}
            </View>
            <View style={{ flexDirection: "row", gap: space(2), marginTop: space(2.5) }}>
              <AddTile icon="create-outline" label="Write" hint="Write a note" onPress={() => router.push({ pathname: "/edit/[id]", params: { id: "new" } })} />
              <AddTile icon="images-outline" label="Pictures" hint="Pick pictures or screenshots" onPress={pickPictures} />
              {Platform.OS !== "web" && <AddTile icon="videocam-outline" label="Video" hint="Pick a video" onPress={pickVideo} />}
            </View>
            {msg && <Text style={{ color: t.muted, marginTop: space(2.5), paddingHorizontal: space(1) }}>{msg}</Text>}
          </View>

          {ready > 0 && (
            <Button
              label={`Review ${ready} ${ready === 1 ? "summary" : "summaries"}`}
              icon="sparkles"
              onPress={() => router.push("/review")}
              style={{ marginTop: space(1) }}
            />
          )}
          {!playStore && failed > 0 && (
            <Button
              label={`Retry ${failed} failed`}
              kind="ghost"
              icon="refresh"
              onPress={retryFailed}
              style={{ marginTop: space(3) }}
            />
          )}
          {busy > 0 && (
            <Text style={{ color: t.muted, marginTop: space(3), textAlign: "center" }}>
              {busy} still summarizing. {Platform.OS === "android" ? "It keeps going if you leave the app." : "Keep the app open."}
            </Text>
          )}
          {inbox.length > 0 && (
            <Text style={[styles.label, { color: t.muted, marginTop: space(6) }]}>Queue</Text>
          )}
        </View>
      }
      ListEmptyComponent={
        <Empty
          title="Your inbox is empty"
          body={playStore ? "Share a permitted video file, screenshot or your own text. Manual notes work without an AI key. Automatic social-media link retrieval is not available." : "Tap Share on a Reel, a Short or a post with slides, and pick Reelbrain. Screenshots and pages from other apps work too. It lands here, and you keep scrolling."}
        />
      }
      renderItem={({ item }) => (
        <InboxRow
          item={item}
          onOpen={() => item.status === "ready" && router.push({ pathname: "/review", params: { start: item.id } })}
          onRetry={() => retry(item.id)}
          onRemove={() => remove(item.id)}
        />
      )}
    />
  );
}

/** One way to add something. */
function AddTile({ icon, label, hint, onPress }: { icon: IconName; label: string; hint: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint}
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space(1.5), minHeight: 48, borderRadius: 14, backgroundColor: t.soft, opacity: pressed ? 0.6 : 1 })}
    >
      <Icon name={icon} size={18} color={t.accent} />
      <Text numberOfLines={1} style={{ color: t.accent, fontWeight: "700", fontSize: 15 }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** What a row says before its note exists. */
function waitingTitle(item: Item): string {
  if (item.kind === "file") return item.fileName ?? "Video file";
  if (item.kind === "pictures") return `${item.pictures?.length ?? 0} ${item.pictures?.length === 1 ? "picture" : "pictures"}`;
  if (item.kind === "text") return (item.text ?? "").slice(0, 120);
  return item.url;
}

function InboxRow({
  item,
  onOpen,
  onRetry,
  onRemove,
}: {
  item: Item;
  onOpen: () => void;
  onRetry: () => void;
  onRemove: () => void;
}) {
  const t = useTheme();
  const color =
    item.status === "failed" ? t.danger : t.muted;
  return (
    <Pressable onPress={onOpen} style={[styles.card, { backgroundColor: t.card, borderColor: t.border }, lift(t)]}>
      <View style={{ flexDirection: "row", alignItems: "center", marginBottom: space(2) }}>
        <View style={{ flex: 1 }}>
          <SourceBadge item={item} />
        </View>
        {item.status === "processing" && <ActivityIndicator size="small" color={t.accent} />}
        {item.status === "ready" && (
          <Pill
            label={item.tookMs ? `Ready in ${Math.max(1, Math.round(item.tookMs / 1000))} s` : "Ready"}
            tone="ok"
            icon="checkmark-circle"
          />
        )}
        {item.status === "pending" && <Pill label={playStore ? "Needs approval" : "Waiting"} icon="time-outline" />}
        {item.status === "failed" && <Pill label="Failed" tone="danger" icon="alert-circle" />}
      </View>
      <Text style={{ color: t.text, fontSize: 16, fontWeight: "700", lineHeight: 22 }} numberOfLines={2}>
        {item.result?.title ?? waitingTitle(item)}
      </Text>
      {item.status === "ready" && costLine(item) ? <Text style={{ color: t.muted, fontSize: 13, marginTop: space(1) }}>{costLine(item)}</Text> : null}
      {item.status !== "pending" && (
        <Text style={{ color, marginTop: space(1.5), lineHeight: 20 }} numberOfLines={3}>
          {item.status === "ready" ? (item.result?.summary ?? statusLabel(item)) : statusLabel(item)}
        </Text>
      )}
      {autoRetryLabel(item, AUTO_RETRY_MINUTES.length) && (
        <Text style={{ color: t.accent, marginTop: space(1.5), fontWeight: "600" }}>
          {autoRetryLabel(item, AUTO_RETRY_MINUTES.length)}
        </Text>
      )}
      {item.status === "failed" && item.platform === "instagram" && (
        <Text style={{ color: t.muted, marginTop: space(2), fontSize: 13, lineHeight: 19 }}>
          Tip: take screenshots of the post, or save the video, and share those to Reelbrain.
        </Text>
      )}
      {(item.status === "failed" || (playStore && item.status === "pending")) && (
        <View style={{ flexDirection: "row", gap: space(2), marginTop: space(3) }}>
          <Button label={playStore ? "Review & summarize" : "Retry"} kind="ghost" icon="refresh" onPress={onRetry} style={styles.btnSmall} />
          <Button label="Remove" kind="danger" icon="trash-outline" onPress={onRemove} style={styles.btnSmall} />
        </View>
      )}
    </Pressable>
  );
}
