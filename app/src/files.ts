export type VideoInput = { uri: string; name?: string | null; mime?: string | null; size?: number | null };
export type StoredVideo = { uri: string; name: string; mime: string; size: number };

const MIME: Record<string, string> = {
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  "3gp": "video/3gpp",
  mpeg: "video/mpeg",
  mpg: "video/mpeg",
  avi: "video/x-msvideo",
  mkv: "video/x-matroska",
};

/**
 * Copies a shared or picked video into the app's own storage. Android deletes
 * cache files at will, and a queued video must still be there when the app opens later.
 */
export async function importVideo(input: VideoInput): Promise<StoredVideo> {
  const fs = await import("expo-file-system");
  const dir = new fs.Directory(fs.Paths.document, "videos");
  if (!dir.exists) dir.create({ intermediates: true });

  const from = input.uri.startsWith("/") ? `file://${input.uri}` : input.uri;
  const ext = (input.name?.split(".").pop() ?? "mp4").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "mp4";
  const dest = new fs.File(dir, `v-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`);
  // copy() is async in this SDK. Without await, the check below sees an empty file.
  await new fs.File(from).copy(dest);
  if (!dest.exists || !(dest.size ?? 0)) {
    throw new Error("The copy of the video is empty.");
  }

  return {
    uri: dest.uri,
    size: dest.size ?? input.size ?? 0,
    name: input.name || `video.${ext}`,
    mime: input.mime && input.mime.startsWith("video/") ? input.mime : (MIME[ext] ?? "video/mp4"),
  };
}

/** Actual size of the stored file in bytes. 0 means the copy is empty or missing. */
export async function videoSize(uri: string): Promise<number> {
  const fs = await import("expo-file-system");
  const f = new fs.File(uri);
  return f.exists ? (f.size ?? 0) : 0;
}

/** Reads the file as base64 in native code. Avoids slow and fragile byte conversion in JS. */
export async function readVideoBase64(uri: string): Promise<string> {
  const fs = await import("expo-file-system");
  return new fs.File(uri).base64();
}

export async function readVideo(uri: string): Promise<Uint8Array> {
  const fs = await import("expo-file-system");
  const raw: unknown = await new fs.File(uri).bytes();
  return raw instanceof Uint8Array ? raw : new Uint8Array(raw as ArrayBuffer);
}

/** Deletes a stored video. Safe to call twice. */
export async function discardVideo(uri?: string): Promise<void> {
  if (!uri) return;
  try {
    const fs = await import("expo-file-system");
    const file = new fs.File(uri);
    if (file.exists) file.delete();
  } catch {
    // Nothing to clean up.
  }
}
