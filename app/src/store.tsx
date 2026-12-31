import { playStore } from "./play";
import { loadPlayKeys, savePlayKeys, serializePlayNotes } from "./play-vault";
import { mayDispatch, pageWorkActive, routeIdentity } from "./play-consent";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createLibraryPersistence } from "./library-persistence";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Alert, AppState } from "react-native";
import { clearDoneNotice, keepAlive, queueIdle } from "./background";
import { detectPlatform, extractUrl, instagramShortcode } from "./links";
import { importVideo, type VideoInput } from "./files";
import { MAX_PICTURES, importPicture, type PictureInput } from "./pictures";
import { dropPage, dropPages, loadPage, savePage } from "./page";
import { addUse } from "./cost";
import { autoStyles, findStyle, isBuiltIn } from "./styles";
import { buildPage, discardVideo, summarizeItem } from "./summarize";
import { OFFLINE_MESSAGE, SummarizeError, isNetworkError } from "./retry";
import { DEFAULT_MODELS, emptyKeys, PROVIDERS, PROVIDER_IDS } from "./providers";
import type { Folder, Item, NoteStyle, PageInfo, Picture, Settings, Summary, Spend, Usage } from "./types";

const KEY = "recap:v1";
const CONCURRENCY = 3;
/** Minutes to wait before each automatic retry of a failed item. */
export const AUTO_RETRY_MINUTES = [2, 5, 15, 30];

type Data = {
  items: Item[];
  folders: Folder[];
  settings: Settings;
  /** Everything the AI used since 1.8, also for notes that are gone. */
  spent?: Spend;
};

const EMPTY: Data = {
  items: [],
  folders: [],
  settings: { provider: "gemini", keys: emptyKeys(), models: { ...DEFAULT_MODELS }, autoStyles: [], plainFirst: true, theme: "system", styleEdits: {}, customStyles: [] },
};

/** Reads saved settings, including the older single-key format from v1.0.0 to v1.0.2. */
function migrateSettings(raw: unknown): Settings {
  const s = (raw ?? {}) as Partial<Settings> & { apiKey?: string; model?: string; pages?: boolean };
  return {
    provider: s.provider ?? "gemini",
    keys: { ...EMPTY.settings.keys, ...(s.keys ?? {}), ...(!s.keys && s.apiKey ? { gemini: s.apiKey } : {}) },
    models: { ...EMPTY.settings.models, ...(s.models ?? {}), ...(!s.models && s.model ? { gemini: s.model } : {}) },
    instagramLoggedIn: !!s.instagramLoggedIn,
    // Up to 1.7 every new note also got a fun page. Now a note starts plain, and the reader picks more.
    autoStyles: s.plainFirst ? (s.autoStyles ?? []) : [],
    plainFirst: true,
    theme: s.theme ?? "system",
    styleEdits: s.styleEdits ?? {},
    customStyles: s.customStyles ?? [],
    pageProvider: s.pageProvider,
  };
}

export type NoteInput = { result: Summary; folderId?: string; url?: string };

type Store = Data & {
  loaded: boolean;
  loadError: boolean;
  retryLoad: () => void;
  addLink: (text: string) => { ok: boolean; reason?: string };
  addFile: (file: VideoInput) => Promise<{ ok: boolean; reason?: string }>;
  /** Pictures shared together make one note. */
  addPictures: (files: PictureInput[], text?: string) => Promise<{ ok: boolean; reason?: string }>;
  /** Rough words for the AI to turn into a note. */
  addText: (text: string, folderId?: string) => { ok: boolean; reason?: string };
  /** Anything a person shares or pastes as text: a link, or the words of a post. */
  addShared: (text: string) => { ok: boolean; reason?: string };
  retry: (id: string) => void;
  retryFailed: () => void;
  remove: (id: string) => void;
  saveTo: (id: string, folderId: string) => void;
  /** Writes a new note by hand. It skips the inbox. */
  createNote: (note: NoteInput) => Item;
  updateNote: (id: string, note: NoteInput) => void;
  removeMany: (ids: string[]) => void;
  /** Moves notes to a folder. No folder id means "no folder". */
  moveMany: (ids: string[], folderId?: string) => void;
  createFolder: (name: string) => Folder;
  renameFolder: (id: string, name: string) => void;
  deleteFolder: (id: string) => void;
  updateSettings: (s: Partial<Omit<Settings, "keys">>) => void;
  saveProviderSettings: (s: Pick<Settings, "provider" | "keys" | "models">) => Promise<void>;
  /** Books what an AI request used. Without a note it only counts in the total. */
  book: (use: Usage, on?: { id: string; part: string; name: string }) => void;
  /** Builds a version of a note in a style. With ask, changes the page it already has. */
  makePage: (id: string, styleId: string, ask?: string) => void;
  removePage: (id: string, styleId: string) => void;
  /** After a failed change, goes back to the page from before. */
  keepPage: (id: string, styleId: string) => void;
  /** Saves a style: an edit of a built-in one, or the person's own. */
  saveStyle: (style: NoteStyle) => void;
  /** Deletes an own style. Puts a built-in one back to how it came. */
  dropStyle: (id: string) => void;
};

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore outside StoreProvider");
  return s;
}

/** A fresh place in line for one version of a note. */
function queued(settings: Settings, styleId: string, before?: PageInfo, ask?: string): PageInfo {
  const s = findStyle(settings, styleId);
  return { state: "queued", version: before?.version ?? 0, name: s?.name ?? before?.name ?? "Page", look: s?.look ?? before?.look ?? "fun", ask };
}

/** Reads saved versions. Puts half-built ones back in line, and brings over the single page from 1.5. */
function loadPages(i: Item & { page?: PageInfo["state"]; pageVersion?: number }): Item["pages"] {
  const pages = i.pages ?? (i.page ? { kid: { state: i.page, version: i.pageVersion ?? 0, name: "Fun page", look: "fun" as const } } : undefined);
  if (!pages) return undefined;
  return Object.fromEntries(Object.entries(pages).map(([k, p]) => [k, playStore && (p.state === "queued" || p.state === "building") ? { ...p, state: "failed" as const, error: "Request this page again to send it to AI." } : p.state === "building" ? { ...p, state: "queued" as const } : p]));
}

function discardFiles(i?: Item) {
  for (const uri of [i?.fileUri, ...(i?.pictures ?? []).map((p) => p.uri)]) if (uri && !uri.startsWith("data:")) discardVideo(uri);
}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const persistence = useMemo(() => createLibraryPersistence(AsyncStorage, KEY), []);
  const retryLoad = useCallback(() => {
    setLoadError(false);
    setLoadAttempt((n) => n + 1);
  }, []);
  const dataRef = useRef(data);
  dataRef.current = data;
  const running = useRef(new Set<string>());
  const drawing = useRef(false);
  // Never persist approval with a queued file or restore it across an app restart.
  const approvals = useRef(new Map<string, string>());
  const pageApprovals = useRef(new Map<string, string>());
  const route = (settings: Settings) => routeIdentity(settings.provider + "/" + (settings.pageProvider ?? ""), PROVIDER_IDS.filter((id) => !!settings.keys[id]));
  const requestApproval = useCallback((id: string) => {
    const { items, settings } = dataRef.current;
    const item = items.find((i) => i.id === id);
    if (!item || (item.status !== "pending" && item.status !== "failed")) return;
    if (!settings.keys[settings.provider]) {
      Alert.alert("Connect a provider first", "Add an AI key in Settings. This item stays on your device.");
      return;
    }
    const identity = route(settings);
    const configured = PROVIDER_IDS.filter((p) => !!settings.keys[p]).map((p) => PROVIDERS[p].name).join(", ");
    const content = item.kind === "pictures" ? "selected pictures and accompanying text" : item.kind === "file" ? "selected video (including audio and visual content)" : item.kind === "text" ? "shared text" : "link and retrieved page contents";
    Alert.alert("Send to AI?", "The " + content + " may leave your device. Summarizer: " + PROVIDERS[settings.provider].name + ". Configured providers that may process content: " + configured + ". Providers may retain content or bill you under their terms. Only continue if you have permission to share the contents.", [
      { text: "Cancel", style: "cancel" },
      { text: "Send to AI", onPress: () => {
        const current = dataRef.current;
        const stillHere = current.items.some((i) => i.id === id && (i.status === "pending" || i.status === "failed"));
        if (!stillHere || route(current.settings) !== identity) return;
        approvals.current.set(id, identity);
        setData((d) => ({ ...d, items: d.items.map((i) => i.id === id ? { ...i, status: "pending", error: undefined, retryAt: undefined } : i) }));
      } },
    ], { cancelable: true });
  }, []);

  // Load (or retry). Items left "processing" by a killed app go back to the queue.
  // A failed load must never unlock writes or the empty placeholder library.
  useEffect(() => {
    let active = true;
    persistence
      .load(async (record) => {
        const saved = record === null ? EMPTY : record as unknown as Data;
        const settings = migrateSettings(saved.settings);
        if (playStore) {
          try {
            const vault = await import("expo-secure-store");
            settings.keys = await loadPlayKeys(vault, PROVIDER_IDS, settings.keys);
          } catch {
            // Keep notes available; do not use or persist an unencrypted legacy key.
            settings.keys = emptyKeys();
            Alert.alert("Provider keys unavailable", "Your notes were loaded, but secure storage could not load or migrate your AI keys. Reopen the app or enter them again in Settings.");
          }
        }
        return {
          ...EMPTY,
          ...saved,
          settings,
          items: (saved.items ?? []).map((i) => ({
            ...i,
            status: i.status === "processing" ? "pending" : i.status,
            pages: loadPages(i),
            ...(playStore ? { retryAt: undefined } : {}),
          })),
        };
      })
      .then((hydrated) => {
        if (!active) return;
        setData(hydrated);
        setLoaded(true);
      })
      .catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, [loadAttempt, persistence]);

  useEffect(() => {
    if (loaded) persistence.save(playStore ? serializePlayNotes(data) : JSON.stringify(data)).catch(() => {});
  }, [data, loaded, persistence]);

  const changeSettings = useCallback((s: Partial<Settings>) => setData((d) => {
    const settings = { ...d.settings, ...s };
    const changed = playStore && route(settings) !== route(d.settings);
    return {
      ...d, settings,
      ...(changed ? { items: d.items.map((i) => ({
        ...i, pages: i.pages && Object.fromEntries(Object.entries(i.pages).map(([style, page]) => [
          style, page.state === "queued" ? { ...page, state: "failed" as const, error: "Provider changed. Request this page again." } : page,
        ])),
      })) } : {}),
    };
  }), []);

  const patchPage = useCallback((id: string, style: string, patch: Partial<PageInfo>) => {
    setData((d) => ({
      ...d,
      items: d.items.map((i) => (i.id === id && i.pages?.[style] ? { ...i, pages: { ...i.pages, [style]: { ...i.pages[style], ...patch } } } : i)),
    }));
  }, []);

  const patchItem = useCallback((id: string, patch: Partial<Item>) => {
    setData((d) => ({ ...d, items: d.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  }, []);

  const book = useCallback<Store["book"]>((use, on) => {
    setData((d) => ({
      ...d,
      spent: addUse(d.spent, "", use),
      items: on ? d.items.map((i) => (i.id === on.id ? { ...i, spend: { ...i.spend, [on.part]: addUse(i.spend?.[on.part], on.name, use) } } : i)) : d.items,
    }));
  }, []);

  const pump = useCallback(() => {
    const { items, settings } = dataRef.current;
    if (!settings.keys[settings.provider]) return;
    const now = Date.now();
    const queue = items.filter(
      (i) =>
        !running.current.has(i.id) &&
        mayDispatch(playStore, approvals.current.get(i.id), route(settings)) &&
        (i.status === "pending" || (i.status === "failed" && i.retryAt !== undefined && i.retryAt <= now)),
    );
    const free = CONCURRENCY - running.current.size;
    for (const item of queue.slice(0, Math.max(0, free))) {
      running.current.add(item.id);
      const startedAt = Date.now();
      patchItem(item.id, { status: "processing", error: undefined, retryAt: undefined });
      summarizeItem(item, settings, (progress) => patchItem(item.id, { progress }), (u) => book(u, { id: item.id, part: "note", name: "Plain note" }))
        .then((result) => {
          patchItem(item.id, {
            status: "ready",
            result,
            tookMs: Date.now() - startedAt,
            progress: undefined,
            fileUri: undefined,
            pictures: undefined,
            autoRetries: undefined,
            retryAt: undefined,
            pages: Object.fromEntries((playStore ? [] : autoStyles(dataRef.current.settings)).map((s) => [s, queued(dataRef.current.settings, s)])),
          });
          // The notes are saved. The video and pictures are no longer needed.
          discardFiles(item);
        })
        .catch((e: unknown) => {
          // Busy servers and dropped connections get a few automatic retries. Wrong keys and missing speech do not.
          const offline = !(e instanceof SummarizeError) && isNetworkError(e);
          const transient = e instanceof SummarizeError ? e.transient : offline;
          const used = item.autoRetries ?? 0;
          const wait = playStore ? undefined : AUTO_RETRY_MINUTES[used];
          patchItem(item.id, {
            status: "failed",
            progress: undefined,
            error: offline ? OFFLINE_MESSAGE : e instanceof Error ? e.message : "Something went wrong.",
            autoRetries: transient && wait !== undefined ? used + 1 : used,
            retryAt: transient && wait !== undefined ? Date.now() + wait * 60_000 : undefined,
          });
        })
        .finally(() => {
          running.current.delete(item.id);
          approvals.current.delete(item.id);
          setTimeout(pump, 0);
        });
    }
  }, [patchItem, book]);

  // Pages are built one at a time, after the notes. The plain note is readable the whole time.
  const pumpPages = useCallback(() => {
    if (drawing.current) return;
    const { items, settings } = dataRef.current;
    let found: { item: Item; styleId: string } | undefined;
    for (const item of items) {
      const hit = item.result && Object.entries(item.pages ?? {}).find(([style, p]) => p.state === "queued" && mayDispatch(playStore, pageApprovals.current.get(item.id + "/" + style), route(settings)));
      if (hit) {
        found = { item, styleId: hit[0] };
        break;
      }
    }
    if (!found?.item.result) return;
    const { item, styleId } = found;
    const note = found.item.result;
    const ask = item.pages?.[styleId]?.ask;
    drawing.current = true;
    patchPage(item.id, styleId, { state: "building", error: undefined });
    (async () => {
      const style = findStyle(settings, styleId);
      const old = ask ? await loadPage(item.id, styleId) : null;
      if (!style && !old) throw new SummarizeError("This style was deleted.");
      const html = await buildPage(
        note,
        item.kind === "file" ? "" : item.url,
        style ?? { name: item.pages?.[styleId]?.name ?? "Page", prompt: "Keep the style of the page as it is." },
        settings,
        ask && old ? { page: old, ask } : undefined,
        (u) => book(u, { id: item.id, part: styleId, name: style?.name ?? item.pages?.[styleId]?.name ?? "Page" }),
      );
      const now = dataRef.current.items.find((i) => i.id === item.id);
      const info = now?.pages?.[styleId];
      if (!now || !info) return;
      // Edited while the page was being built: build it again from the new text.
      if (now.result !== note) return patchPage(item.id, styleId, { state: playStore ? "failed" : "queued", ask: undefined, ...(playStore ? { error: "Note changed; request this page again." } : {}) });
      await savePage(item.id, styleId, html);
      patchPage(item.id, styleId, { state: "ready", version: info.version + 1, ask: undefined });
    })()
      .catch((e: unknown) =>
        patchPage(item.id, styleId, {
          state: "failed",
          error: e instanceof SummarizeError ? e.message : isNetworkError(e) ? "No internet connection." : "The page did not work out.",
        }),
      )
      .finally(() => {
        pageApprovals.current.delete(item.id + "/" + styleId);
        drawing.current = false;
        setTimeout(pumpPages, 0);
      });
  }, [patchPage, book]);

  // Run the queue whenever the data changes or the app comes to the front.
  useEffect(() => {
    if (loaded) pumpPages();
    if (loaded) pump();
  }, [data.items, data.settings.provider, data.settings.keys, data.settings.pageProvider, loaded, pump, pumpPages]);

  // Wake up when the next automatic retry is due.
  useEffect(() => {
    const due = data.items
      .filter((i) => i.status === "failed" && i.retryAt !== undefined)
      .map((i) => i.retryAt as number);
    if (!due.length) return;
    const timer = setTimeout(pump, Math.max(1000, Math.min(...due) - Date.now()));
    return () => clearTimeout(timer);
  }, [data.items, pump]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") return;
      clearDoneNotice();
      pump();
    });
    return () => sub.remove();
  }, [pump]);

  // Android freezes a hidden app. While work is left, a background service keeps the queue running.
  useEffect(() => {
    if (!loaded) return;
    const hasKey = !!data.settings.keys[data.settings.provider];
    const active = data.items.filter((i) => i.status === "processing" || (i.status === "pending" && mayDispatch(playStore, approvals.current.get(i.id), route(data.settings)))).length;
    const drawingCount = data.items.reduce(
      (n, i) => n + Object.entries(i.pages ?? {}).filter(([style, p]) => pageWorkActive(p.state, playStore, pageApprovals.current.get(i.id + "/" + style), route(data.settings))).length,
      0,
    );
    const waiting = data.items.filter((i) => i.status === "failed" && i.retryAt !== undefined).length;
    if (hasKey && active > 0) keepAlive(`Making ${active} ${active === 1 ? "note" : "notes"}`);
    else if (drawingCount > 0) keepAlive(`Drawing ${drawingCount} ${drawingCount === 1 ? "note page" : "note pages"}`);
    else if (hasKey && waiting > 0) keepAlive(`Waiting to retry ${waiting} ${waiting === 1 ? "note" : "notes"}`);
    else queueIdle(data.items.filter((i) => i.status === "ready").length);
  }, [data.items, data.settings.keys, data.settings.provider, data.settings.pageProvider, loaded]);

  const addLink = useCallback((text: string) => {
    let url = extractUrl(text);
    if (!url) return { ok: false, reason: "No link found." };
    // Drop Instagram's tracking params so the same Reel never queues twice.
    const igCode = instagramShortcode(url);
    if (igCode) url = `https://www.instagram.com/${/\/p\//i.test(url) ? "p" : "reel"}/${igCode}/`;
    const platform = detectPlatform(url);
    const dupe = dataRef.current.items.find((i) => (i.url === url || (!!igCode && instagramShortcode(i.url) === igCode)) && i.status !== "failed");
    if (dupe) return { ok: true, reason: "Already in your queue." };
    const item: Item = { id: uid(), url, platform, status: "pending", createdAt: Date.now() };
    setData((d) => ({ ...d, items: [item, ...d.items] }));
    return { ok: true };
  }, []);

  const addFile = useCallback(async (file: VideoInput) => {
    if (file.mime && !file.mime.startsWith("video/")) return { ok: false, reason: "Only videos and pictures work." };
    try {
      const v = await importVideo(file);
      const item: Item = {
        id: uid(),
        url: v.uri,
        platform: "file",
        kind: "file",
        fileUri: v.uri,
        fileName: v.name,
        fileMime: v.mime,
        fileSize: v.size,
        status: "pending",
        createdAt: Date.now(),
      };
      setData((d) => ({ ...d, items: [item, ...d.items] }));
      return { ok: true };
    } catch {
      return { ok: false, reason: "Could not read that video." };
    }
  }, []);

  const addPictures = useCallback(async (files: PictureInput[], text?: string) => {
    const pictures: Picture[] = [];
    let bad = 0;
    for (const f of files) {
      if (pictures.length >= MAX_PICTURES) break;
      try {
        pictures.push(...(await importPicture(f)));
      } catch {
        bad++;
      }
    }
    if (!pictures.length) return { ok: false, reason: "Could not read these pictures." };
    const over = pictures.length > MAX_PICTURES || files.length > MAX_PICTURES;
    const item: Item = {
      id: uid(),
      url: "",
      platform: "pictures",
      kind: "pictures",
      pictures: pictures.slice(0, MAX_PICTURES),
      text: text?.trim() || undefined,
      status: "pending",
      createdAt: Date.now(),
    };
    setData((d) => ({ ...d, items: [item, ...d.items] }));
    if (over) return { ok: true, reason: `Added the first ${MAX_PICTURES} pictures. One note holds no more.` };
    if (bad) return { ok: true, reason: `Added. ${bad} ${bad === 1 ? "picture" : "pictures"} did not open.` };
    return { ok: true };
  }, []);

  const addText = useCallback((text: string, folderId?: string) => {
    const words = text.trim();
    if (words.length < 15) return { ok: false, reason: "Write a little more first." };
    const item: Item = { id: uid(), url: "", platform: "text", kind: "text", text: words.slice(0, 40_000), folderId, status: "pending", createdAt: Date.now() };
    setData((d) => ({ ...d, items: [item, ...d.items] }));
    return { ok: true };
  }, []);

  const addShared = useCallback(
    (text: string) => {
      const url = extractUrl(text);
      if (!url) return text.trim() ? addText(text) : { ok: false, reason: "Nothing to add." };
      // Some apps share the whole post next to its link. Then the words are already here.
      const words = text.replace(url, "").trim();
      return detectPlatform(url) === "other" && words.length >= 200 ? addText(text) : addLink(url);
    },
    [addLink, addText],
  );

  const store = useMemo<Store>(
    () => ({
      ...data,
      loaded,
      loadError,
      retryLoad,
      addLink,
      addFile,
      addPictures,
      addText,
      addShared,
      retry: (id) => {
        if (playStore) requestApproval(id);
        else patchItem(id, { status: "pending", error: undefined, progress: undefined, autoRetries: 0, retryAt: undefined });
      },
      retryFailed: () =>
        setData((d) => ({
          ...d,
          items: d.items.map((i) =>
            i.status === "failed"
              ? { ...i, status: "pending", error: undefined, autoRetries: 0, retryAt: undefined }
              : i,
          ),
        })),
      remove: (id) => {
        discardFiles(dataRef.current.items.find((i) => i.id === id));
        dropPages([dataRef.current.items.find((i) => i.id === id)]);
        setData((d) => ({ ...d, items: d.items.filter((i) => i.id !== id) }));
      },
      saveTo: (id, folderId) => patchItem(id, { status: "saved", folderId, savedAt: Date.now() }),
      createNote: ({ result, folderId, url }) => {
        const now = Date.now();
        const item: Item = {
          id: uid(),
          url: url?.trim() ?? "",
          platform: "note",
          kind: "link",
          status: "saved",
          createdAt: now,
          savedAt: now,
          result,
          folderId,
        };
        setData((d) => ({ ...d, items: [item, ...d.items] }));
        return item;
      },
      updateNote: (id, { result, folderId, url }) =>
        setData((d) => ({
          ...d,
          items: d.items.map((i) => {
            if (i.id !== id) return i;
            const same = JSON.stringify(i.result) === JSON.stringify(result);
            return {
              ...i,
              result: same ? i.result : result,
              folderId,
              ...(url !== undefined && i.kind !== "file" ? { url: url.trim() } : {}),
              // New words need new pages.
              ...(!same && i.pages
                ? { pages: Object.fromEntries(Object.entries(i.pages).map(([k, p]) => [k, playStore ? { ...p, state: "failed" as const, error: "Note changed; request this page again." } : queued(d.settings, k, p)])) }
                : {}),
            };
          }),
        })),
      makePage: (id, styleId, ask) => {
        const settings = dataRef.current.settings;
        const identity = route(settings);
        const act = () => {
          if (playStore && route(dataRef.current.settings) !== identity) return;
          pageApprovals.current.set(id + "/" + styleId, identity);
          setData((d) => ({
            ...d,
            items: d.items.map((i) =>
              i.id === id ? { ...i, pages: { ...i.pages, [styleId]: queued(d.settings, styleId, i.pages?.[styleId], ask?.trim() || undefined) } } : i,
            ),
          }));
        };
        if (!playStore) act();
        else {
          const p = settings.pageProvider && settings.keys[settings.pageProvider] ? settings.pageProvider : settings.provider;
          Alert.alert("Generate page with AI?", "This sends the note and any change instructions to " + PROVIDERS[p].name + ". Provider terms and billing apply.", [
            { text: "Cancel", style: "cancel" }, { text: "Send to AI", onPress: act },
          ], { cancelable: true });
        }
      },
      keepPage: (id, styleId) => patchPage(id, styleId, { state: "ready", error: undefined, ask: undefined }),
      removePage: (id, styleId) => {
        dropPage(id, styleId);
        setData((d) => ({
          ...d,
          items: d.items.map((i) => {
            if (i.id !== id || !i.pages) return i;
            const { [styleId]: _gone, ...pages } = i.pages;
            return { ...i, pages };
          }),
        }));
      },
      saveStyle: (style) =>
        setData((d) => {
          const s = d.settings;
          if (isBuiltIn(style.id)) {
            const { id: _id, ...edit } = style;
            return { ...d, settings: { ...s, styleEdits: { ...s.styleEdits, [style.id]: edit } } };
          }
          const mine = s.customStyles ?? [];
          const has = mine.some((x) => x.id === style.id);
          return { ...d, settings: { ...s, customStyles: has ? mine.map((x) => (x.id === style.id ? style : x)) : [...mine, style] } };
        }),
      dropStyle: (id) =>
        setData((d) => {
          const s = d.settings;
          const { [id]: _gone, ...styleEdits } = s.styleEdits ?? {};
          if (isBuiltIn(id)) return { ...d, settings: { ...s, styleEdits } };
          return {
            ...d,
            settings: { ...s, customStyles: (s.customStyles ?? []).filter((x) => x.id !== id), autoStyles: (s.autoStyles ?? []).filter((x) => x !== id) },
          };
        }),
      removeMany: (ids) => {
        const gone = new Set(ids);
        for (const i of dataRef.current.items) if (gone.has(i.id)) discardFiles(i);
        dropPages(dataRef.current.items.filter((i) => gone.has(i.id)));
        setData((d) => ({ ...d, items: d.items.filter((i) => !gone.has(i.id)) }));
      },
      moveMany: (ids, folderId) => {
        const moved = new Set(ids);
        setData((d) => ({ ...d, items: d.items.map((i) => (moved.has(i.id) ? { ...i, folderId } : i)) }));
      },
      createFolder: (name) => {
        const clean = name.trim();
        const existing = dataRef.current.folders.find(
          (f) => f.name.toLowerCase() === clean.toLowerCase(),
        );
        if (existing) return existing;
        const folder: Folder = { id: uid(), name: clean, createdAt: Date.now() };
        setData((d) => ({ ...d, folders: [...d.folders, folder] }));
        return folder;
      },
      renameFolder: (id, name) =>
        setData((d) => ({
          ...d,
          folders: d.folders.map((f) => (f.id === id ? { ...f, name: name.trim() } : f)),
        })),
      deleteFolder: (id) =>
        setData((d) => ({
          ...d,
          folders: d.folders.filter((f) => f.id !== id),
          // Notes in a deleted folder stay in Notes, with no folder.
          items: d.items.map((i) => (i.folderId === id ? { ...i, folderId: undefined } : i)),
        })),
      book,
      updateSettings: changeSettings,
      saveProviderSettings: async (s) => {
        if (playStore) {
          const vault = await import("expo-secure-store");
          await savePlayKeys(vault, PROVIDER_IDS, s.keys);
        }
        changeSettings(s);
      },
    }),
    [data, loaded, loadError, retryLoad, addLink, addFile, addPictures, addText, addShared, patchItem, patchPage, book, requestApproval, changeSettings],
  );

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}
