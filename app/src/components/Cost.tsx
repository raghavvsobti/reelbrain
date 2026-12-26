import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { PRICES_CHECKED, money, tokens, total } from "../cost";
import { radius, space, useTheme } from "../theme";
import type { Item, Spend } from "../types";
import { Icon } from "../ui";

export const COST_NOTE = `An estimate at list prices from ${PRICES_CHECKED}. On a free tier you pay $0.`;

/** "$0.0031 for 12.4k tokens", or nothing when the note has no count. */
export function costLine(item: Item): string {
  const all = Object.values(item.spend ?? {});
  if (!all.length) return "";
  const s = total(all);
  return `${money(s)} for ${tokens(s.input + s.output)} tokens`;
}

/** What the AI used for this note. A tap shows each part. */
export function Cost({ item }: { item: Item }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  if (item.platform === "note" && !item.spend) return null;
  const parts = Object.entries(item.spend ?? {});
  const line = (label: string, s: Spend, strong = false) => (
    <View key={label} style={{ flexDirection: "row", gap: space(3), paddingVertical: space(2.5), borderTopWidth: 1, borderColor: t.border }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text, fontWeight: strong ? "800" : "600", fontSize: 15 }}>{label}</Text>
        <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19 }}>
          {s.input + s.output > 0 ? `${tokens(s.input)} in, ${tokens(s.output)} out, ` : ""}
          {s.calls} {s.calls === 1 ? "request" : "requests"}
        </Text>
      </View>
      <Text style={{ color: t.text, fontWeight: strong ? "800" : "600", fontSize: 15, fontVariant: ["tabular-nums"] }}>{money(s)}</Text>
    </View>
  );
  if (!parts.length)
    return <Text style={{ color: t.muted, fontSize: 13, marginTop: space(7) }}>No cost on record. The count started in version 1.8.</Text>;
  return (
    <View style={{ marginTop: space(7), marginBottom: space(2), borderRadius: radius.md, borderWidth: 1, borderColor: t.border, backgroundColor: t.card, paddingHorizontal: space(4) }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`AI cost: ${costLine(item)}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((o) => !o)}
        style={{ flexDirection: "row", alignItems: "center", gap: space(2.5), minHeight: 52 }}
      >
        <Icon name="receipt-outline" size={18} color={t.accent} />
        <Text style={{ color: t.text, fontWeight: "700", fontSize: 15 }}>AI cost</Text>
        <Text numberOfLines={1} style={{ flex: 1, textAlign: "right", color: t.muted, fontSize: 14 }}>{costLine(item)}</Text>
        <Icon name={open ? "chevron-up" : "chevron-down"} size={16} color={t.muted} />
      </Pressable>
      {open && (
        <>
          {parts.map(([k, s]) => line(k === "note" ? "Plain note" : s.name, s))}
          {parts.length > 1 && line("Total", total(parts.map(([, s]) => s)), true)}
          <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19, paddingVertical: space(3), borderTopWidth: 1, borderColor: t.border }}>{COST_NOTE}</Text>
        </>
      )}
    </View>
  );
}
