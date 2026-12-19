import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";
import { useStore } from "../../src/store";
import { lift, radius, space, useTheme } from "../../src/theme";
import type { Item } from "../../src/types";
import { Button, Chip, Fab, Icon, Pill, SourceBadge, confirmAction, formatDay, styles } from "../../src/ui";

type SortKey = "date" | "title" | "folder";
type Sort = { key: SortKey; asc: boolean };

const ALL = "all";
const NONE = "none";

/** Every saved note in one sortable table. Search, filter by folder, select several, add by hand. */
export default function Notes() {
  const t = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const wide = width >= 720;
  const { items, folders, createFolder, removeMany, moveMany } = useStore();

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<string>(ALL);
  const [sort, setSort] = useState<Sort>({ key: "date", asc: false });
  const [selected, setSelected] = useState<string[]>([]);
  const [moving, setMoving] = useState(false);
  const [addingFolder, setAddingFolder] = useState(false);
  const [folderName, setFolderName] = useState("");

  const notes = useMemo(() => items.filter((i) => i.status === "saved" && i.result), [items]);
  const folderName_ = (id?: string) => folders.find((f) => f.id === id)?.name ?? "";
  const unfiled = notes.filter((n) => !folderName_(n.folderId)).length;
  const activeFilter = filter === ALL || filter === NONE || folders.some((f) => f.id === filter) ? filter : ALL;

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = notes.filter((n) => {
      if (activeFilter === NONE && folderName_(n.folderId)) return false;
      if (activeFilter !== ALL && activeFilter !== NONE && n.folderId !== activeFilter) return false;
      if (!q) return true;
      const r = n.result!;
      return [r.title, r.takeaway ?? "", r.summary, ...r.keyPoints, ...r.actionItems, ...r.tags, ...(r.mentions ?? []), ...(r.sections ?? []).flatMap((x) => [x.heading, ...x.items]), folderName_(n.folderId)]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
    const dir = sort.asc ? 1 : -1;
    return list.sort((a, b) => {
      if (sort.key === "title") return dir * a.result!.title.localeCompare(b.result!.title);
      if (sort.key === "folder")
        return dir * folderName_(a.folderId).localeCompare(folderName_(b.folderId)) || (b.savedAt ?? 0) - (a.savedAt ?? 0);
      return dir * ((a.savedAt ?? 0) - (b.savedAt ?? 0));
    });
    // folderName_ reads folders, which is listed below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notes, folders, query, activeFilter, sort]);

  const selecting = selected.length > 0;
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const clear = () => {
    setSelected([]);
    setMoving(false);
  };
  const sortBy = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, asc: !s.asc } : { key, asc: key !== "date" }));

  const addFolder = () => {
    if (!folderName.trim()) return;
    setFilter(createFolder(folderName).id);
    setFolderName("");
    setAddingFolder(false);
  };

  const deleteSelected = () =>
    confirmAction(
      `Delete ${selected.length} ${selected.length === 1 ? "note" : "notes"}?`,
      "This cannot be undone.",
      "Delete",
      () => {
        removeMany(selected);
        clear();
      },
    );

  const header = (
    <View>
      {/* Search */}
      <View
        style={[
          styles.input,
          { flexDirection: "row", alignItems: "center", gap: space(2), borderColor: t.border, backgroundColor: t.card, paddingVertical: 0 },
        ]}
      >
        <Icon name="search" size={18} color={t.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search your notes"
          placeholderTextColor={t.muted}
          style={{ flex: 1, color: t.text, fontSize: 16, paddingVertical: space(3) }}
        />
        {query ? (
          <Pressable onPress={() => setQuery("")} hitSlop={10} accessibilityLabel="Clear search">
            <Icon name="close-circle" size={18} color={t.muted} />
          </Pressable>
        ) : null}
      </View>

      {/* Folder filter */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: space(3) }}>
        <Chip label={`All  ${notes.length}`} active={activeFilter === ALL} onPress={() => setFilter(ALL)} />
        {folders.map((f) => (
          <Chip
            key={f.id}
            label={`${f.name}  ${notes.filter((n) => n.folderId === f.id).length}`}
            active={activeFilter === f.id}
            onPress={() => setFilter(f.id)}
          />
        ))}
        {unfiled > 0 && folders.length > 0 && (
          <Chip label={`No folder  ${unfiled}`} active={activeFilter === NONE} onPress={() => setFilter(NONE)} />
        )}
        <Chip label="+ Folder" active={addingFolder} onPress={() => setAddingFolder((a) => !a)} />
      </ScrollView>

      {addingFolder && (
        <View style={{ flexDirection: "row", gap: space(2), marginTop: space(1) }}>
          <TextInput
            autoFocus
            value={folderName}
            onChangeText={setFolderName}
            onSubmitEditing={addFolder}
            placeholder="New folder name"
            placeholderTextColor={t.muted}
            style={[styles.input, { flex: 1, color: t.text, borderColor: t.border, backgroundColor: t.card }]}
          />
          <Button label="Create" onPress={addFolder} disabled={!folderName.trim()} />
        </View>
      )}

      {activeFilter !== ALL && activeFilter !== NONE && !selecting && (
        <Pressable
          onPress={() => router.push(`/folder/${activeFilter}`)}
          style={{ flexDirection: "row", alignItems: "center", gap: space(1.5), marginTop: space(1), paddingVertical: space(1) }}
        >
          <Icon name="folder-open-outline" size={15} color={t.accent} />
          <Text style={{ color: t.accent, fontWeight: "700" }}>Rename or delete this folder</Text>
        </Pressable>
      )}

      {/* Bulk actions */}
      {selecting && (
        <View
          style={[
            styles.card,
            { backgroundColor: t.soft, borderColor: t.accent, marginTop: space(2), marginBottom: 0, padding: space(3) },
          ]}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
            <Text style={{ color: t.text, fontWeight: "800", flex: 1 }}>{selected.length} selected</Text>
            <Button label="Move" kind="ghost" icon="folder-outline" onPress={() => setMoving((m) => !m)} style={styles.btnSmall} />
            <Button label="Delete" kind="danger" icon="trash-outline" onPress={deleteSelected} style={styles.btnSmall} />
            <Pressable onPress={clear} hitSlop={10} accessibilityLabel="Cancel selection">
              <Icon name="close" size={22} color={t.text} />
            </Pressable>
          </View>
          {moving && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: space(3) }}>
              {folders.map((f) => (
                <Chip
                  key={f.id}
                  label={f.name}
                  onPress={() => {
                    moveMany(selected, f.id);
                    clear();
                  }}
                />
              ))}
              <Chip
                label="No folder"
                onPress={() => {
                  moveMany(selected, undefined);
                  clear();
                }}
              />
            </View>
          )}
        </View>
      )}

      {/* Table head */}
      {rows.length > 0 && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            marginTop: space(3),
            backgroundColor: t.sub,
            borderColor: t.border,
            borderWidth: 1,
            borderTopLeftRadius: radius.md,
            borderTopRightRadius: radius.md,
            paddingHorizontal: space(3),
          }}
        >
          <Pressable
            onPress={() => setSelected(selected.length === rows.length ? [] : rows.map((r) => r.id))}
            hitSlop={8}
            accessibilityLabel="Select all"
            style={{ width: 30 }}
          >
            <Icon
              name={selecting && selected.length === rows.length ? "checkbox" : "square-outline"}
              size={18}
              color={selecting ? t.accent : t.muted}
            />
          </Pressable>
          <HeadCell label="Title" k="title" sort={sort} onPress={sortBy} style={{ flex: 1 }} />
          {wide && <Text style={[styles.label, { color: t.muted, width: 110 }]}>Source</Text>}
          {wide && <Text style={[styles.label, { color: t.muted, width: 170 }]}>Tags</Text>}
          <HeadCell label="Folder" k="folder" sort={sort} onPress={sortBy} style={{ width: wide ? 140 : 92 }} />
          <HeadCell label="Date" k="date" sort={sort} onPress={sortBy} style={{ width: 62, justifyContent: "flex-end" }} />
        </View>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <FlatList
        data={rows}
        keyExtractor={(i) => i.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: space(4), paddingBottom: space(28), maxWidth: 1100, width: "100%", alignSelf: "center" }}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <View style={{ alignItems: "center", paddingVertical: space(14), paddingHorizontal: space(6) }}>
            <View
              style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: t.sub, alignItems: "center", justifyContent: "center", marginBottom: space(4) }}
            >
              <Icon name={notes.length ? "search" : "reader-outline"} size={28} color={t.muted} />
            </View>
            <Text style={{ color: t.text, fontSize: 18, fontWeight: "800", marginBottom: space(2) }}>
              {notes.length ? "No notes match" : "No notes yet"}
            </Text>
            <Text style={{ color: t.muted, textAlign: "center", lineHeight: 21 }}>
              {notes.length
                ? "Try another search or folder."
                : "Save a summary from your inbox, or tap New note to write one."}
            </Text>
          </View>
        }
        renderItem={({ item, index }) => (
          <NoteRow
            item={item}
            folder={folderName_(item.folderId)}
            wide={wide}
            last={index === rows.length - 1}
            selecting={selecting}
            selected={selected.includes(item.id)}
            onPress={() => (selecting ? toggle(item.id) : router.push(`/note/${item.id}`))}
            onSelect={() => toggle(item.id)}
          />
        )}
      />
      {!selecting && (
        <Fab
          label="New note"
          icon="add"
          onPress={() =>
            router.push({
              pathname: "/edit/[id]",
              params: { id: "new", folder: activeFilter !== ALL && activeFilter !== NONE ? activeFilter : "" },
            })
          }
        />
      )}
    </View>
  );
}

function HeadCell({
  label,
  k,
  sort,
  onPress,
  style,
}: {
  label: string;
  k: SortKey;
  sort: Sort;
  onPress: (k: SortKey) => void;
  style: object;
}) {
  const t = useTheme();
  const on = sort.key === k;
  return (
    <Pressable
      onPress={() => onPress(k)}
      accessibilityRole="button"
      accessibilityLabel={`Sort by ${label}`}
      style={[{ flexDirection: "row", alignItems: "center", gap: 3, paddingVertical: space(2.5) }, style]}
    >
      <Text style={[styles.label, { color: on ? t.accent : t.muted }]}>{label}</Text>
      {on && <Icon name={sort.asc ? "arrow-up" : "arrow-down"} size={12} color={t.accent} />}
    </Pressable>
  );
}

function NoteRow({
  item,
  folder,
  wide,
  last,
  selecting,
  selected,
  onPress,
  onSelect,
}: {
  item: Item;
  folder: string;
  wide: boolean;
  last: boolean;
  selecting: boolean;
  selected: boolean;
  onPress: () => void;
  onSelect: () => void;
}) {
  const t = useTheme();
  const r = item.result!;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onSelect}
      style={({ pressed }) => [
        {
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: selected ? t.soft : pressed ? t.sub : t.card,
          borderColor: t.border,
          borderLeftWidth: 1,
          borderRightWidth: 1,
          borderBottomWidth: 1,
          paddingHorizontal: space(3),
          paddingVertical: space(3),
        },
        last && { borderBottomLeftRadius: radius.md, borderBottomRightRadius: radius.md },
        last && lift(t, 1),
      ]}
    >
      <Pressable onPress={onSelect} hitSlop={8} style={{ width: 30 }} accessibilityLabel={selected ? "Deselect" : "Select"}>
        <Icon
          name={selected ? "checkbox" : "square-outline"}
          size={18}
          color={selected ? t.accent : selecting ? t.muted : t.border}
        />
      </Pressable>
      <View style={{ flex: 1, paddingRight: space(2) }}>
        <Text style={{ color: t.text, fontSize: 15, fontWeight: "700", lineHeight: 20 }} numberOfLines={2}>
          {r.title}
        </Text>
        {!wide && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: space(2), marginTop: space(1) }}>
            <SourceBadge item={item} compact />
            {r.tags[0] ? (
              <Text style={{ color: t.muted, fontSize: 12, flexShrink: 1 }} numberOfLines={1}>
                #{r.tags[0]}
              </Text>
            ) : null}
          </View>
        )}
        {wide && (
          <Text style={{ color: t.muted, fontSize: 13, marginTop: 2 }} numberOfLines={1}>
            {r.summary}
          </Text>
        )}
      </View>
      {wide && (
        <View style={{ width: 110 }}>
          <SourceBadge item={item} compact />
        </View>
      )}
      {wide && (
        <Text style={{ width: 170, color: t.muted, fontSize: 13, paddingRight: space(2) }} numberOfLines={1}>
          {r.tags.map((x) => `#${x}`).join(" ")}
        </Text>
      )}
      <View style={{ width: wide ? 140 : 92, paddingRight: space(1) }}>
        {folder ? <Pill label={folder} tone="accent" /> : <Text style={{ color: t.muted, fontSize: 12 }}>No folder</Text>}
      </View>
      <Text style={{ width: 62, textAlign: "right", color: t.muted, fontSize: 12, fontVariant: ["tabular-nums"] }}>
        {formatDay(item.savedAt ?? item.createdAt)}
      </Text>
    </Pressable>
  );
}
