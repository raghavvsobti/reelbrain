// No React Native imports: this storage boundary is tested with fake encrypted and note stores.
export const VAULT_KEY = "reelbrain.provider.keys.v1";
export type Vault = { getItemAsync: (key: string) => Promise<string | null>; setItemAsync: (key: string, value: string) => Promise<void> };

function normalize<K extends string>(ids: readonly K[], value: unknown): Record<K, string> {
  const v = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return Object.fromEntries(ids.map(id => [id, typeof v[id] === "string" ? v[id] : ""])) as Record<K, string>;
}

// A single encrypted record is authoritative (including deliberately cleared keys).
// Older Play test installations may contain plaintext keys; move them before scrubbing notes.
export async function loadPlayKeys<K extends string>(vault: Vault, ids: readonly K[], legacy: unknown): Promise<Record<K, string>> {
  const value = await vault.getItemAsync(VAULT_KEY);
  if (value !== null) {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid encrypted record");
    return normalize(ids, parsed);
  }
  const keys = normalize(ids, legacy);
  if (Object.values(keys).some(Boolean)) await savePlayKeys(vault, ids, keys);
  return keys;
}
export async function savePlayKeys<K extends string>(vault: Vault, ids: readonly K[], keys: Record<K, string>): Promise<void> {
  await vault.setItemAsync(VAULT_KEY, JSON.stringify(normalize(ids, keys)));
}
export function serializePlayNotes<T extends { settings: object }>(data: T): string {
  const settings = { ...data.settings } as Record<string, unknown>;
  delete settings.keys;
  delete settings.apiKey; // old single-provider format, not part of current Settings
  return JSON.stringify({ ...data, settings });
}
