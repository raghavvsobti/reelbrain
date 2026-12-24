import AsyncStorage from "@react-native-async-storage/async-storage";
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
import { AppState } from "react-native";
import { clearDoneNotice, keepAlive, queueIdle } from "./background";
import { detectPlatform, extractUrl, instagramShortcode } from "./links";
import { importVideo, type VideoInput } from "./files";
import { dropPages, savePage } from "./page";
import { buildPage, discardVideo, summarizeItem } from "./summarize";
import { OFFLINE_MESSAGE, SummarizeError, isNetworkError } from "./retry";
import { DEFAULT_MODELS, emptyKeys } from "./providers";
import type { Folder, Item, Settings, Summary } from "./types";

const KEY = "recap:v1";
const CONCURRENCY = 3;
/** Minutes to wait before each automatic retry of a failed item. */
export const AUTO_RETRY_MINUTES = [2, 5, 15, 30];

type Data = { items: Item[]; folders: Folder[]; settings: Settings };

const EMPTY: Data = {
  items: [],
  folders: [],
  settings: { provider: "gemini", keys: emptyKeys(), models: { ...DEFAULT_MODELS }, pages: true },
};

/** Reads saved settings, including the older single-key format from v1.0.0 to v1.0.2. */
function migrateSettings(raw: unknown): Settings {
  const s = (raw ?? {}) as Partial<Settings> & { apiKey?: string; model?: string };
  return {
    provider: s.provider ?? "gemini",
    keys: { ...EMPTY.settings.keys, ...(s.keys ?? {}), ...(!s.keys && s.apiKey ? { gemini: s.apiKey } : {}) },
    models: { ...EMPTY.settings.models, ...(s.models ?? {}), ...(!s.models && s.model ? { gemini: s.model } : {}) },
    instagramLoggedIn: !!s.instagramLoggedIn,
    pages: s.pages ?? true,
    pageProvider: s.pageProvider,
  };
}

export type NoteInput = { result: Summary; folderId?: string; url?: string };

type Store = Data & {
  loaded: boolean;
  addLink: (text: string) => { ok: boolean; reason?: string };
  addFile: (file: VideoInput) => Promise<{ ok: boolean; reason?: string }>;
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
  updateSettings: (s: Partial<Settings>) => void;
  /** Builds a page for a note, or a fresh one. */
  makePage: (id: string) => void;
};

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore outside StoreProvider");
  return s;
}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const dataRef = useRef(data);
  dataRef.current = data;
  const running = useRef(new Set<string>());
  const drawing = useRef(false);

  // Load once. Items left "processing" by a killed app go back to the queue.
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw) as Data;
        setData({
          ...EMPTY,
          ...saved,
          settings: migrateSettings(saved.settings),
          items: (saved.items ?? []).map((i) => ({
            ...i,
            status: i.status === "processing" ? "pending" : i.status,
            page: i.page === "building" ? "queued" : i.page,
          })),
        });
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    if (loaded) AsyncStorage.setItem(KEY, JSON.stringify(data)).catch(() => {});
  }, [data, loaded]);

  const patchItem = useCallback((id: string, patch: Partial<Item>) => {
    setData((d) => ({ ...d, items: d.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  }, []);

  const pump = useCallback(() => {
    const { items, settings } = dataRef.current;
    if (!settings.keys[settings.provider]) return;
    const now = Date.now();
    const queue = items.filter(
      (i) =>
        !running.current.has(i.id) &&
        (i.status === "pending" || (i.status === "failed" && i.retryAt !== undefined && i.retryAt <= now)),
    );
    const free = CONCURRENCY - running.current.size;
    for (const item of queue.slice(0, Math.max(0, free))) {
      running.current.add(item.id);
      const startedAt = Date.now();
      patchItem(item.id, { status: "processing", error: undefined, retryAt: undefined });
      summarizeItem(item, settings, (progress) => patchItem(item.id, { progress }))
        .then((result) => {
          patchItem(item.id, {
            status: "ready",
            result,
            tookMs: Date.now() - startedAt,
            progress: undefined,
            fileUri: undefined,
            autoRetries: undefined,
            retryAt: undefined,
            page: dataRef.current.settings.pages === false ? undefined : "queued",
          });
          // The notes are saved. The video is no longer needed.
          discardVideo(item.fileUri);
        })
        .catch((e: unknown) => {
          // Busy servers and dropped connections get a few automatic retries. Wrong keys and missing speech do not.
          const offline = !(e instanceof SummarizeError) && isNetworkError(e);
          const transient = e instanceof SummarizeError ? e.transient : offline;
          const used = item.autoRetries ?? 0;
          const wait = AUTO_RETRY_MINUTES[used];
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
          setTimeout(pump, 0);
        });
    }
  }, [patchItem]);

  // Pages are built one at a time, after the notes. The plain note is readable the whole time.
  const pumpPages = useCallback(() => {
    if (drawing.current) return;
    const { items, settings } = dataRef.current;
    const item = items.find((i) => i.page === "queued" && i.result);
    if (!item?.result) return;
    drawing.current = true;
    const note = item.result;
    patchItem(item.id, { page: "building", pageError: undefined });
    buildPage(note, item.kind === "file" ? "" : item.url, settings)
      .then(async (html) => {
        const now = dataRef.current.items.find((i) => i.id === item.id);
        if (!now) return;
        // Edited while the page was being built: build it again from the new text.
        if (now.result !== note) return patchItem(item.id, { page: "queued" });
        await savePage(item.id, html);
        patchItem(item.id, { page: "ready", pageVersion: (now.pageVersion ?? 0) + 1 });
      })
      .catch((e: unknown) =>
        patchItem(item.id, {
          page: "failed",
          pageError: e instanceof SummarizeError ? e.message : isNetworkError(e) ? "No internet connection." : "The page did not work out.",
        }),
      )
      .finally(() => {
        drawing.current = false;
        setTimeout(pumpPages, 0);
      });
  }, [patchItem]);

  // Run the queue whenever the data changes or the app comes to the front.
  useEffect(() => {
    if (loaded) pumpPages();
    if (loaded) pump();
  }, [data.items, data.settings.provider, data.settings.keys, loaded, pump, pumpPages]);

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
    const active = data.items.filter((i) => i.status === "pending" || i.status === "processing").length;
    const drawingCount = data.items.filter((i) => i.page === "queued" || i.page === "building").length;
    const waiting = data.items.filter((i) => i.status === "failed" && i.retryAt !== undefined).length;
    if (hasKey && active > 0) keepAlive(`Summarizing ${active} ${active === 1 ? "video" : "videos"}`);
    else if (drawingCount > 0) keepAlive(`Drawing ${drawingCount} ${drawingCount === 1 ? "note page" : "note pages"}`);
    else if (hasKey && waiting > 0) keepAlive(`Waiting to retry ${waiting} ${waiting === 1 ? "video" : "videos"}`);
    else queueIdle(data.items.filter((i) => i.status === "ready").length);
  }, [data.items, data.settings.keys, data.settings.provider, loaded]);

  const addLink = useCallback((text: string) => {
    let url = extractUrl(text);
    if (!url) return { ok: false, reason: "No link found." };
    // Drop Instagram's tracking params so the same Reel never queues twice.
    const igCode = instagramShortcode(url);
    if (igCode) url = `https://www.instagram.com/reel/${igCode}/`;
    const platform = detectPlatform(url);
    if (platform === "other") return { ok: false, reason: "Only YouTube and Instagram links work." };
    const dupe = dataRef.current.items.find((i) => i.url === url && i.status !== "failed");
    if (dupe) return { ok: true, reason: "Already in your queue." };
    const item: Item = { id: uid(), url, platform, status: "pending", createdAt: Date.now() };
    setData((d) => ({ ...d, items: [item, ...d.items] }));
    return { ok: true };
  }, []);

  const addFile = useCallback(async (file: VideoInput) => {
    if (file.mime && !file.mime.startsWith("video/")) return { ok: false, reason: "Only video files work." };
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

  const store = useMemo<Store>(
    () => ({
      ...data,
      loaded,
      addLink,
      addFile,
      retry: (id) =>
        patchItem(id, { status: "pending", error: undefined, progress: undefined, autoRetries: 0, retryAt: undefined }),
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
        discardVideo(dataRef.current.items.find((i) => i.id === id)?.fileUri);
        dropPages([id]);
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
              // New words need a new page.
              ...(!same && i.page ? { page: d.settings.pages === false ? undefined : ("queued" as const) } : {}),
            };
          }),
        })),
      makePage: (id) => patchItem(id, { page: "queued", pageError: undefined }),
      removeMany: (ids) => {
        const gone = new Set(ids);
        for (const i of dataRef.current.items) if (gone.has(i.id)) discardVideo(i.fileUri);
        dropPages(ids);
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
      updateSettings: (s) => setData((d) => ({ ...d, settings: { ...d.settings, ...s } })),
    }),
    [data, loaded, addLink, addFile, patchItem],
  );

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}
