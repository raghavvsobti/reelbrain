import Ionicons from "@expo/vector-icons/Ionicons";
import type { ComponentProps, ReactNode } from "react";
import { ActivityIndicator, Alert, Image, Linking, Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { lift, radius, space, useTheme, type Theme } from "./theme";
import type { Item, Summary } from "./types";

export type IconName = ComponentProps<typeof Ionicons>["name"];
export const Icon = Ionicons;

/** The app mark: a note page with a play button. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <Image
      source={require("../assets/logo.png")}
      style={{ width: size, height: size, borderRadius: size * 0.22 }}
      accessibilityLabel="Reelbrain logo"
    />
  );
}

/** Asks before a destructive action. Works on the phone and in the browser. */
export function confirmAction(title: string, body: string | undefined, action: string, run: () => void) {
  if (Platform.OS === "web") {
    if (window.confirm(body ? `${title} ${body}` : title)) run();
    return;
  }
  Alert.alert(title, body, [
    { text: "Cancel", style: "cancel" },
    { text: action, style: "destructive", onPress: run },
  ]);
}

export function IconButton({
  name,
  label,
  onPress,
  color,
  size = 22,
}: {
  name: IconName;
  /** Read by screen readers. */
  label: string;
  onPress: () => void;
  color?: string;
  size?: number;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => ({ padding: space(2), borderRadius: radius.pill, opacity: pressed ? 0.5 : 1 })}
    >
      <Icon name={name} size={size} color={color ?? t.text} />
    </Pressable>
  );
}

const SOURCES: Record<Item["platform"], { label: string; icon: IconName; color: keyof Theme }> = {
  youtube: { label: "YouTube", icon: "logo-youtube", color: "youtube" },
  instagram: { label: "Instagram", icon: "logo-instagram", color: "instagram" },
  file: { label: "Video file", icon: "videocam", color: "file" },
  note: { label: "Written", icon: "create", color: "note" },
  other: { label: "Link", icon: "link", color: "note" },
};

/** A small colored icon and name for where a note came from. */
export function SourceBadge({ item, compact }: { item: Item; compact?: boolean }) {
  const t = useTheme();
  const s = SOURCES[item.platform] ?? SOURCES.other;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space(1.5) }}>
      <Icon name={s.icon} size={compact ? 13 : 15} color={t[s.color]} />
      <Text style={{ color: t.muted, fontSize: compact ? 12 : 13, fontWeight: "600" }}>{s.label}</Text>
    </View>
  );
}

export function Pill({ label, tone = "plain", icon }: { label: string; tone?: "plain" | "accent" | "ok" | "danger"; icon?: IconName }) {
  const t = useTheme();
  const bg = tone === "accent" ? t.soft : tone === "ok" ? t.okSoft : tone === "danger" ? t.dangerSoft : t.sub;
  const fg = tone === "accent" ? t.accent : tone === "ok" ? t.ok : tone === "danger" ? t.danger : t.muted;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: space(1),
        backgroundColor: bg,
        borderRadius: radius.pill,
        paddingHorizontal: space(2.5),
        paddingVertical: space(1),
        alignSelf: "flex-start",
        maxWidth: "100%",
      }}
    >
      {icon && <Icon name={icon} size={12} color={fg} />}
      <Text style={{ color: fg, fontSize: 12, fontWeight: "700", flexShrink: 1 }} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** The floating action button. */
export function Fab({ label, icon, onPress }: { label: string; icon: IconName; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        {
          position: "absolute",
          right: space(4),
          bottom: space(4),
          flexDirection: "row",
          alignItems: "center",
          gap: space(1.5),
          backgroundColor: t.accent,
          borderRadius: radius.pill,
          paddingVertical: space(3.5),
          paddingLeft: space(4),
          paddingRight: space(5),
          opacity: pressed ? 0.85 : 1,
        },
        lift(t, 2),
      ]}
    >
      <Icon name={icon} size={20} color={t.accentText} />
      <Text style={{ color: t.accentText, fontWeight: "800", fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

export function formatDay(ms?: number): string {
  if (!ms) return "";
  const d = new Date(ms);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString([], { day: "numeric", month: "short", ...(sameYear ? {} : { year: "2-digit" }) });
}

export function Button({
  label,
  onPress,
  kind = "primary",
  disabled,
  style,
  icon,
}: {
  label: string;
  onPress: () => void;
  kind?: "primary" | "ghost" | "danger";
  disabled?: boolean;
  style?: ViewStyle;
  icon?: IconName;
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
      {icon && <Icon name={icon} size={18} color={fg} />}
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

const SECTION_ICONS: [RegExp, IconName][] = [
  [/comment|viewer|question|q ?& ?a/i, "chatbubbles-outline"],
  [/description|caption|link|resource/i, "link-outline"],
  [/ingredient|grocer|shopping|food|meal/i, "basket-outline"],
  [/step|how|method|routine|workout|exercise|process|instruction|plan/i, "list-outline"],
  [/number|stat|price|cost|budget|money|figure|data/i, "stats-chart-outline"],
  [/mistake|avoid|warning|risk|don.t|caution/i, "warning-outline"],
  [/tool|setting|gear|equipment|setup|app/i, "construct-outline"],
  [/example|case|story/i, "chatbubble-ellipses-outline"],
  [/tip|hack|trick/i, "bulb-outline"],
];
const ORDERED = /step|how|method|routine|process|instruction|order|plan/i;

function sectionIcon(heading: string): IconName {
  return SECTION_ICONS.find(([re]) => re.test(heading))?.[1] ?? "document-text-outline";
}

/** A full note: takeaway, summary, key points, detail sections, actions and mentions. */
export function SummaryView({ summary, url }: { summary: Summary; url: string }) {
  const t = useTheme();
  const sections = summary.sections ?? [];
  const mentions = summary.mentions ?? [];
  return (
    <View>
      <Text style={[styles.h1, { color: t.text }]}>{summary.title}</Text>
      {summary.tags.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(1.5), marginBottom: space(4) }}>
          {summary.tags.map((x) => (
            <Pill key={x} label={`#${x}`} tone="accent" />
          ))}
        </View>
      )}
      {summary.source === "caption" && (
        <Text style={[styles.note, { color: t.muted, borderColor: t.border }]}>
          No video or speech was available, so this comes from the caption only.
        </Text>
      )}

      {summary.takeaway ? (
        <View
          style={{
            backgroundColor: t.soft,
            borderRadius: radius.lg,
            borderLeftWidth: 4,
            borderLeftColor: t.accent,
            padding: space(4),
            marginBottom: space(4),
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: space(1.5), marginBottom: space(1.5) }}>
            <Icon name="bulb" size={15} color={t.accent} />
            <Text style={[styles.label, { color: t.accent }]}>Takeaway</Text>
          </View>
          <Text style={{ color: t.text, fontSize: 18, lineHeight: 26, fontWeight: "700" }}>{summary.takeaway}</Text>
        </View>
      ) : null}

      {summary.summary ? <Text style={[styles.body, { color: t.text }]}>{summary.summary}</Text> : null}

      {summary.keyPoints.length > 0 && (
        <Section title="Key points" icon="sparkles-outline">
          {summary.keyPoints.map((p, i) => (
            <Row key={i} number={i + 1} text={p} />
          ))}
        </Section>
      )}

      {sections.map((x, n) => (
        <Section key={n} title={x.heading} icon={sectionIcon(x.heading)} card>
          {x.items.map((p, i) => (
            <Row key={i} number={ORDERED.test(x.heading) ? i + 1 : undefined} text={p} last={i === x.items.length - 1} divided />
          ))}
        </Section>
      ))}

      {summary.actionItems.length > 0 && (
        <Section title="Do this" icon="checkmark-done-outline" card>
          {summary.actionItems.map((p, i) => (
            <Row key={i} icon="square-outline" text={p} last={i === summary.actionItems.length - 1} divided />
          ))}
        </Section>
      )}

      {mentions.length > 0 && (
        <Section title="Mentioned" icon="pricetags-outline">
          {mentions.map((p, i) => (
            <Row key={i} icon="pricetag-outline" text={p} />
          ))}
        </Section>
      )}

      {url ? (
        <Pressable
          onPress={() => Linking.openURL(url)}
          style={{ flexDirection: "row", alignItems: "center", gap: space(1.5), marginTop: space(7) }}
        >
          <Icon name="open-outline" size={16} color={t.accent} />
          <Text style={{ color: t.accent, fontWeight: "700" }}>Open original video</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Section({ title, icon, card, children }: { title: string; icon: IconName; card?: boolean; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ marginTop: space(7) }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space(2.5), marginBottom: space(2) }}>
        <View
          style={{ width: 30, height: 30, borderRadius: 10, backgroundColor: t.soft, alignItems: "center", justifyContent: "center" }}
        >
          <Icon name={icon} size={16} color={t.accent} />
        </View>
        <Text style={{ color: t.text, fontSize: 19, fontWeight: "800", letterSpacing: -0.2, flex: 1 }}>{title}</Text>
      </View>
      {card ? (
        <View
          style={[
            { backgroundColor: t.card, borderColor: t.border, borderWidth: 1, borderRadius: radius.lg, paddingHorizontal: space(4) },
            lift(t),
          ]}
        >
          {children}
        </View>
      ) : (
        children
      )}
    </View>
  );
}

function Row({
  number,
  icon,
  text,
  divided,
  last,
}: {
  number?: number;
  icon?: IconName;
  text: string;
  divided?: boolean;
  last?: boolean;
}) {
  const t = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        gap: space(3),
        paddingVertical: space(divided ? 3 : 2),
        borderBottomWidth: divided && !last ? StyleSheet.hairlineWidth : 0,
        borderBottomColor: t.border,
      }}
    >
      {number !== undefined ? (
        <View
          style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: t.soft, alignItems: "center", justifyContent: "center", marginTop: 1 }}
        >
          <Text style={{ color: t.accent, fontWeight: "800", fontSize: 12 }}>{number}</Text>
        </View>
      ) : icon ? (
        <View style={{ width: 24, alignItems: "center", marginTop: 3 }}>
          <Icon name={icon} size={18} color={t.accent} />
        </View>
      ) : (
        <View style={{ width: 24, alignItems: "center", marginTop: 10 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: t.accent }} />
        </View>
      )}
      <LinkedText text={text} style={[styles.body, { color: t.text, flex: 1 }]} />
    </View>
  );
}

const URL_RE = /(https?:\/\/[^\s)]+[^\s).,;:!?'"])/g;

/** Text with tappable web links. */
function LinkedText({ text, style }: { text: string; style: object }) {
  const t = useTheme();
  const parts = text.split(URL_RE);
  if (parts.length === 1) return <Text style={style}>{text}</Text>;
  return (
    <Text style={style}>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <Text key={i} style={{ color: t.accent, textDecorationLine: "underline" }} onPress={() => Linking.openURL(p)}>
            {p}
          </Text>
        ) : (
          p
        ),
      )}
    </Text>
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
  return (SOURCES[item.platform] ?? SOURCES.other).label;
}

export const styles = StyleSheet.create({
  btn: {
    paddingVertical: space(3.5),
    paddingHorizontal: space(5),
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: space(2),
    alignItems: "center",
    justifyContent: "center",
  },
  btnText: { fontSize: 16, fontWeight: "700" },
  btnSmall: { paddingVertical: space(2), paddingHorizontal: space(3), borderRadius: 12 },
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
  card: { borderWidth: 1, borderRadius: 18, padding: space(4), marginBottom: space(3) },
  screen: { flex: 1 },
});

/** Switches a note between its page and the plain text. */
export function PageSwitch({ plain, onChange, onRedraw }: { plain: boolean; onChange: (plain: boolean) => void; onRedraw?: () => void }) {
  const t = useTheme();
  const tab = (label: string, icon: IconName, on: boolean, press: () => void) => (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      onPress={press}
      style={{ flex: 1, flexDirection: "row", gap: space(1.5), minHeight: 40, alignItems: "center", justifyContent: "center", borderRadius: radius.pill, backgroundColor: on ? t.card : "transparent" }}
    >
      <Icon name={icon} size={16} color={on ? t.accent : t.muted} />
      <Text style={{ color: on ? t.text : t.muted, fontWeight: "700" }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space(1), paddingHorizontal: space(3), paddingBottom: space(2) }}>
      <View style={{ flex: 1, flexDirection: "row", padding: 4, borderRadius: radius.pill, backgroundColor: t.sub }}>
        {tab("Fun page", "color-palette", !plain, () => onChange(false))}
        {tab("Plain note", "document-text-outline", plain, () => onChange(true))}
      </View>
      {onRedraw && <IconButton name="refresh" label="Draw the page again" onPress={onRedraw} />}
    </View>
  );
}

/** Shown above a plain note while its page is being built, or to ask for one. */
export function PageCard({ item, onMake }: { item: Item; onMake: () => void }) {
  const t = useTheme();
  const busy = item.page === "queued" || item.page === "building";
  return (
    <View style={{ backgroundColor: t.soft, borderRadius: radius.lg, padding: space(4), marginBottom: space(5), gap: space(3) }}>
      <Text style={{ color: t.text, lineHeight: 21 }}>
        {busy
          ? "The AI is drawing a colorful page from this note. Read the plain note while you wait."
          : item.page === "failed"
            ? `The page did not get made. ${item.pageError ?? ""}`
            : "Turn this note into a colorful page with a picture, things to tap and a quiz."}
      </Text>
      {busy ? <ActivityIndicator color={t.accent} /> : <Button label={item.page === "failed" ? "Try again" : "Make a fun page"} icon="color-palette" onPress={onMake} />}
    </View>
  );
}
