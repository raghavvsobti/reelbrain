import type { ReactNode } from "react";
import { Linking, Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { space, useTheme } from "./theme";
import type { Item, Summary } from "./types";

export function Button({
  label,
  onPress,
  kind = "primary",
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: "primary" | "ghost" | "danger";
  disabled?: boolean;
  style?: ViewStyle;
}) {
  const t = useTheme();
  const bg = kind === "primary" ? t.accent : "transparent";
  const fg = kind === "primary" ? t.accentText : kind === "danger" ? t.danger : t.text;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: bg, borderColor: kind === "primary" ? bg : t.border },
        (pressed || disabled) && { opacity: disabled ? 0.4 : 0.75 },
        style,
      ]}
    >
      <Text style={[styles.btnText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

export function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        { borderColor: active ? t.accent : t.border, backgroundColor: active ? t.soft : t.card },
      ]}
    >
      <Text style={{ color: active ? t.accent : t.text, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}

export function Empty({ title, body }: { title: string; body: string }) {
  const t = useTheme();
  return (
    <View style={{ paddingVertical: space(16), paddingHorizontal: space(6), alignItems: "center" }}>
      <Text style={{ color: t.text, fontSize: 18, fontWeight: "700", marginBottom: space(2) }}>
        {title}
      </Text>
      <Text style={{ color: t.muted, textAlign: "center", lineHeight: 21 }}>{body}</Text>
    </View>
  );
}

export function SummaryView({ summary, url }: { summary: Summary; url: string }) {
  const t = useTheme();
  return (
    <View>
      <Text style={[styles.h1, { color: t.text }]}>{summary.title}</Text>
      {summary.tags.length > 0 && (
        <Text style={{ color: t.accent, marginBottom: space(3), fontWeight: "600" }}>
          {summary.tags.map((x) => `#${x}`).join("  ")}
        </Text>
      )}
      {summary.source === "caption" && (
        <Text style={[styles.note, { color: t.muted, borderColor: t.border }]}>
          No video or speech was available, so this comes from the caption only.
        </Text>
      )}
      <Text style={[styles.body, { color: t.text }]}>{summary.summary}</Text>

      <Section title="Key points">
        {summary.keyPoints.map((p, i) => (
          <Row key={i} marker={`${i + 1}`} text={p} />
        ))}
      </Section>

      {summary.actionItems.length > 0 && (
        <Section title="Do this">
          {summary.actionItems.map((p, i) => (
            <Row key={i} marker="→" text={p} />
          ))}
        </Section>
      )}

      {url ? (
        <Pressable onPress={() => Linking.openURL(url)} style={{ marginTop: space(5) }}>
          <Text style={{ color: t.muted, textDecorationLine: "underline" }} numberOfLines={1}>
            Open original
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ marginTop: space(6) }}>
      <Text style={[styles.label, { color: t.muted }]}>{title}</Text>
      {children}
    </View>
  );
}

function Row({ marker, text }: { marker: string; text: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", marginTop: space(3) }}>
      <Text style={{ color: t.accent, fontWeight: "700", width: 24 }}>{marker}</Text>
      <Text style={[styles.body, { color: t.text, flex: 1 }]}>{text}</Text>
    </View>
  );
}

/** "Auto retry at 4:32 PM (1 of 4)" while an automatic retry is waiting, else null. */
export function autoRetryLabel(item: Item, total: number): string | null {
  if (item.status !== "failed" || !item.retryAt) return null;
  const at = new Date(item.retryAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return `Auto retry at ${at} (${item.autoRetries ?? 1} of ${total})`;
}

export function statusLabel(item: Item): string {
  switch (item.status) {
    case "pending":
      return "Waiting";
    case "processing":
      return item.progress ?? "Summarizing…";
    case "ready":
      return "Ready to review";
    case "failed":
      return item.error ?? "Failed";
    case "saved":
      return "Saved";
  }
}

export function sourceLabel(item: Item): string {
  if (item.platform === "file") return "Video file";
  return item.platform === "youtube" ? "YouTube" : item.platform === "instagram" ? "Instagram" : "Link";
}

export const styles = StyleSheet.create({
  btn: {
    paddingVertical: space(3.5),
    paddingHorizontal: space(5),
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  btnText: { fontSize: 16, fontWeight: "700" },
  chip: {
    paddingVertical: space(2),
    paddingHorizontal: space(3.5),
    borderRadius: 999,
    borderWidth: 1,
    marginRight: space(2),
    marginBottom: space(2),
  },
  h1: { fontSize: 24, fontWeight: "800", lineHeight: 30, marginBottom: space(2) },
  body: { fontSize: 16, lineHeight: 24 },
  label: { fontSize: 12, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
  note: {
    borderWidth: 1,
    borderRadius: 10,
    padding: space(3),
    marginBottom: space(3),
    fontSize: 13,
  },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: space(4),
    paddingVertical: space(3),
    fontSize: 16,
  },
  card: { borderWidth: 1, borderRadius: 16, padding: space(4), marginBottom: space(3) },
  screen: { flex: 1 },
});
