import * as Clipboard from "expo-clipboard";
import * as DocumentPicker from "expo-document-picker";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, FlatList, Platform, Pressable, Text, TextInput, View } from "react-native";
import { AUTO_RETRY_MINUTES, useStore } from "../../src/store";
import { space, useTheme } from "../../src/theme";
import { PROVIDERS } from "../../src/providers";
import { Button, Empty, sourceLabel, statusLabel, styles, autoRetryLabel } from "../../src/ui";
import type { Item } from "../../src/types";

export default function Inbox() {
  const t = useTheme();
  const router = useRouter();
  const { items, addLink, addFile, retry, retryFailed, remove, settings } = useStore();
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const inbox = items.filter((i) => i.status !== "saved");
  const ready = inbox.filter((i) => i.status === "ready").length;
  const failed = inbox.filter((i) => i.status === "failed").length;
  const busy = inbox.filter((i) => i.status === "pending" || i.status === "processing").length;

  const add = async (value?: string) => {
    const input = value ?? text;
    const res = addLink(input);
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

  const paste = async () => {
    const clip = await Clipboard.getStringAsync();
    if (clip) add(clip);
    else setMsg("Clipboard is empty.");
  };

  return (
    <FlatList
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={{ padding: space(4), paddingBottom: space(10) }}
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

          <View style={{ flexDirection: "row", gap: space(2) }}>
            <TextInput
              value={text}
              onChangeText={setText}
              onSubmitEditing={() => add()}
              placeholder="Paste a YouTube or Instagram link"
              placeholderTextColor={t.muted}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="go"
              style={[styles.input, { flex: 1, color: t.text, borderColor: t.border, backgroundColor: t.card }]}
            />
            {text ? (
              <Button label="Add" onPress={() => add()} />
            ) : (
              <Button label="Paste" kind="ghost" onPress={paste} />
            )}
          </View>
          {Platform.OS !== "web" && (
            <Button
              label="Pick a video from your phone"
              kind="ghost"
              onPress={pickVideo}
              style={{ marginTop: space(2) }}
            />
          )}
          {msg && <Text style={{ color: t.muted, marginTop: space(2) }}>{msg}</Text>}

          {ready > 0 && (
            <Button
              label={`Review ${ready} ${ready === 1 ? "summary" : "summaries"}`}
              onPress={() => router.push("/review")}
              style={{ marginTop: space(4) }}
            />
          )}
          {failed > 0 && (
            <Button
              label={`Retry ${failed} failed`}
              kind="ghost"
              onPress={retryFailed}
              style={{ marginTop: space(3) }}
            />
          )}
          {busy > 0 && (
            <Text style={{ color: t.muted, marginTop: space(3), textAlign: "center" }}>
              {busy} still summarizing. Keep the app open.
            </Text>
          )}
        </View>
      }
      ListEmptyComponent={
        <Empty
          title="Your inbox is empty"
          body="In Instagram or YouTube, tap Share on a Reel or Short and pick Reelbrain. It lands here, and you keep scrolling. If Instagram fails, save the Reel to your phone and share the video file to Reelbrain."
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
    item.status === "failed" ? t.danger : item.status === "ready" ? t.ok : t.muted;
  return (
    <Pressable onPress={onOpen} style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
      <View style={{ flexDirection: "row", alignItems: "center", marginBottom: space(1.5) }}>
        <Text style={[styles.label, { color: t.accent, flex: 1 }]}>{sourceLabel(item)}</Text>
        {item.status === "processing" && <ActivityIndicator size="small" color={t.accent} />}
      </View>
      <Text style={{ color: t.text, fontSize: 16, fontWeight: "700" }} numberOfLines={2}>
        {item.result?.title ?? (item.kind === "file" ? (item.fileName ?? "Video file") : item.url)}
      </Text>
      <Text style={{ color, marginTop: space(1.5) }} numberOfLines={3}>
        {statusLabel(item)}
      </Text>
      {autoRetryLabel(item, AUTO_RETRY_MINUTES.length) && (
        <Text style={{ color: t.accent, marginTop: space(1.5), fontWeight: "600" }}>
          {autoRetryLabel(item, AUTO_RETRY_MINUTES.length)}
        </Text>
      )}
      {item.status === "failed" && item.platform === "instagram" && (
        <Text style={{ color: t.muted, marginTop: space(2), fontSize: 13, lineHeight: 19 }}>
          Tip: save the Reel to your phone, then share the video to Reelbrain or tap Pick a video.
        </Text>
      )}
      {item.status === "failed" && (
        <View style={{ flexDirection: "row", gap: space(2), marginTop: space(3) }}>
          <Button label="Retry" kind="ghost" onPress={onRetry} />
          <Button label="Remove" kind="danger" onPress={onRemove} />
        </View>
      )}
    </Pressable>
  );
}
