// A failed read is not a new library. Keep the original bytes until a complete
// read, parse and migration succeeds. This guard is shared by Play and sideload.
type Storage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};
type RecordObject = Record<string, unknown>;
const isRecord = (value: unknown): value is RecordObject =>
  !!value && typeof value === "object" && !Array.isArray(value);

function decode(raw: string | null): RecordObject | null {
  if (raw === null) return null;
  const saved: unknown = JSON.parse(raw);
  if (!isRecord(saved) || !Array.isArray(saved.items) || !saved.items.every(isRecord) ||
      (saved.folders !== undefined && (!Array.isArray(saved.folders) || !saved.folders.every(isRecord))) ||
      (saved.settings != null && !isRecord(saved.settings))) {
    throw new Error("Invalid saved library");
  }
  return saved;
}

export function createLibraryPersistence(storage: Storage, key: string) {
  let ready = false;
  let generation = 0;
  return {
    async load<T>(hydrate: (saved: RecordObject | null) => T | Promise<T>): Promise<T> {
      ready = false;
      const attempt = ++generation;
      const result = await hydrate(decode(await storage.getItem(key)));
      if (attempt !== generation) throw new Error("Superseded library load");
      ready = true;
      return result;
    },
    async save(serialized: string): Promise<boolean> {
      if (!ready) return false;
      await storage.setItem(key, serialized);
      return true;
    },
  };
}
