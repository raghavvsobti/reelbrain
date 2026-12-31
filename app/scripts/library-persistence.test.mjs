import assert from "node:assert/strict";
import { createLibraryPersistence } from "../src/library-persistence.ts";

const KEY = "recap:v1";
const original = JSON.stringify({
  items: [{ id: "fictional-note", status: "saved", result: { title: "Desk reset" } }],
  folders: [{ id: "fictional-folder", name: "Practice" }],
  settings: { theme: "dark" },
});
let bytes = original;
let rejectRead = true;
let writes = 0;
const memory = {
  async getItem(key) {
    assert.equal(key, KEY);
    if (rejectRead) throw new Error("synthetic read failure");
    return bytes;
  },
  async setItem(key, serialized) {
    assert.equal(key, KEY);
    writes++;
    bytes = serialized;
  },
};
const storage = createLibraryPersistence(memory, KEY);
const EMPTY = { items: [], folders: [], settings: {} };
const hydrate = (saved) => saved ?? EMPTY;
const saveEmpty = () => storage.save(JSON.stringify(EMPTY));

// Writes would succeed, but a failed read must not permit them.
assert.equal(await saveEmpty(), false);
await assert.rejects(storage.load(hydrate), /synthetic read failure/);
assert.equal(await saveEmpty(), false);
assert.equal(writes, 0);
assert.equal(bytes, original);

// Retry uses the original note bytes, not an empty placeholder.
rejectRead = false;
const recovered = await storage.load(hydrate);
assert.deepEqual(recovered, JSON.parse(original));
assert.equal(await storage.save(JSON.stringify(recovered)), true);
assert.equal(bytes, original);

// Malformed JSON and structurally invalid data must be preserved too.
for (const invalid of ["", "{broken", "null", "[]", "{}", '{"items":null}', '{"items":[null]}', '{"items":[],"folders":null}', '{"items":[],"settings":"bad"}']) {
  bytes = invalid;
  const count = writes;
  await assert.rejects(storage.load(hydrate));
  assert.equal(await saveEmpty(), false);
  assert.equal(writes, count);
  assert.equal(bytes, invalid);
}
bytes = original;
await assert.rejects(storage.load(() => { throw new Error("migration failed"); }), /migration failed/);
assert.equal(await saveEmpty(), false);
assert.equal(bytes, original);

// An actually missing record permits creating and saving a new library.
bytes = null;
assert.deepEqual(await storage.load(hydrate), EMPTY);
assert.equal(await storage.save(original), true);
assert.equal(bytes, original);

// A delayed/superseded read cannot re-enable writes after a newer failed read.
let finish;
const concurrent = createLibraryPersistence({
  getItem: () => new Promise((resolve) => { finish = resolve; }),
  setItem: memory.setItem,
}, KEY);
const first = concurrent.load(hydrate);
const firstFinish = finish;
const second = concurrent.load(hydrate);
finish("{broken");
await assert.rejects(second);
firstFinish(original);
await assert.rejects(first, /Superseded library load/);
assert.equal(await concurrent.save(original), false);

// Pre-folders saved records are still decoded without inventing new content.
bytes = JSON.stringify({ items: [{ id: "legacy" }], settings: { apiKey: "FAKE" } });
assert.deepEqual(await storage.load(hydrate), JSON.parse(bytes));
console.log("Library startup guard: failed read, retry, malformed data, failed migration, initial save, overlapping loads and legacy record checks passed.");
