import assert from "node:assert/strict";
import { loadPlayKeys, savePlayKeys, serializePlayNotes, VAULT_KEY } from "../src/play-vault.ts";
const ids = ["gemini", "groq"];
const fake = "TEST-NOT-A-REAL-PROVIDER-KEY";
const memory = new Map();
const vault = {
  getItemAsync: async key => memory.get(key) ?? null,
  setItemAsync: async (key, value) => memory.set(key, value),
};
const original = { items: [{ title: "Fictional note" }], folders: [{ name: "Fictional folder" }], settings: { provider: "gemini", keys: { gemini: fake, groq: "" }, apiKey: fake, theme: "dark" } };
const moved = await loadPlayKeys(vault, ids, original.settings.keys);
assert.deepEqual(moved, { gemini: fake, groq: "" });
assert.equal(JSON.parse(memory.get(VAULT_KEY)).gemini, fake);
const plain = serializePlayNotes(original);
assert.ok(!plain.includes(fake));
const clean = JSON.parse(plain);
assert.deepEqual(clean.items, original.items);
assert.deepEqual(clean.folders, original.folders);
assert.equal(clean.settings.theme, "dark");
assert.ok(!("keys" in clean.settings) && !("apiKey" in clean.settings));
// On restart, secure storage is authoritative, not stale pre-migration plaintext.
assert.deepEqual(await loadPlayKeys(vault, ids, { gemini: "stale" }), moved);
await savePlayKeys(vault, ids, { gemini: "", groq: "" });
assert.deepEqual(await loadPlayKeys(vault, ids, { gemini: fake }), { gemini: "", groq: "" });
assert.deepEqual(await loadPlayKeys({ ...vault, getItemAsync: async () => null }, ids, {}), { gemini: "", groq: "" });
// Failed storage cannot look like a successful migration or explicit credential save.
const failed = { getItemAsync: async () => null, setItemAsync: async () => { throw new Error("test offline"); } };
await assert.rejects(loadPlayKeys(failed, ids, { gemini: fake }), /test offline/);
await assert.rejects(savePlayKeys(failed, ids, { gemini: fake, groq: "" }), /test offline/);
console.log("Play credential migration, clear, reload, error, and plaintext exclusion checks passed.");
