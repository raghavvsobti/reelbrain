import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { Platform } from "react-native";
import type { Picture } from "./types";

// Shared and picked pictures: screenshots, saved posts, photos of a page.

export type PictureInput = { uri: string; name?: string | null; mime?: string | null };

/** Pictures in one note. A post on Instagram holds 20 at most. */
export const MAX_PICTURES = 20;
const WIDTH = 1200;
/** A picture taller than this many times its width is a scrolling screenshot. AIs shrink those until the words blur. */
const TALL = 2.4;
const PIECE = 1.8;
const OVERLAP = 0.12;

/** Cut lines for a picture, top to bottom. Pieces overlap, so no line of text gets lost at a cut. */
export function cuts(width: number, height: number): { y: number; h: number }[] {
  if (height <= width * TALL) return [{ y: 0, h: height }];
  const h = Math.round(width * PIECE);
  const step = Math.round(h * (1 - OVERLAP));
  const out: { y: number; h: number }[] = [];
  for (let y = 0; ; y += step) {
    if (y + h >= height) {
      out.push({ y: Math.max(0, height - h), h: Math.min(h, height) });
      return out;
    }
    out.push({ y, h });
  }
}

/** Makes a picture small enough to send, turns it into a JPEG, and stores it with the app. Long screenshots become several. */
export async function importPicture(input: PictureInput): Promise<Picture[]> {
  const uri = input.uri.startsWith("/") ? `file://${input.uri}` : input.uri;
  const full = await ImageManipulator.manipulate(uri).renderAsync();
  const out: Picture[] = [];
  for (const { y, h } of cuts(full.width, full.height)) {
    const work = ImageManipulator.manipulate(uri);
    if (h < full.height) work.crop({ originX: 0, originY: y, width: full.width, height: h });
    if (full.width > WIDTH) work.resize({ width: WIDTH });
    const made = await (await work.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.82, base64: Platform.OS === "web" });
    out.push({ uri: Platform.OS === "web" ? `data:image/jpeg;base64,${(made.base64 ?? "").replace(/^data:[^,]*,/, "")}` : await keep(made.uri) });
    if (out.length >= MAX_PICTURES) break;
  }
  return out;
}

/** Android clears the cache when it likes. A queued picture has to survive that. */
async function keep(uri: string): Promise<string> {
  const fs = await import("expo-file-system");
  const dir = new fs.Directory(fs.Paths.document, "pictures");
  if (!dir.exists) dir.create({ intermediates: true });
  const dest = new fs.File(dir, `p-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`);
  const from = new fs.File(uri);
  await from.copy(dest);
  if (!dest.exists || !(dest.size ?? 0)) throw new Error("The copy of the picture is empty.");
  try {
    from.delete();
  } catch {
    // Android clears the cache anyway.
  }
  return dest.uri;
}

/** The picture as base64. Empty when the file is gone. */
export async function readPicture(p: Picture): Promise<string> {
  if (p.uri.startsWith("data:")) return p.uri.slice(p.uri.indexOf(",") + 1);
  const fs = await import("expo-file-system");
  const file = new fs.File(p.uri);
  return file.exists ? file.base64() : "";
}
