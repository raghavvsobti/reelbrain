import { getShareExtensionKey } from "expo-share-intent";

// The iOS share extension opens the app with a deep link. Send it home;
// ShareCatcher in _layout picks up the shared link from there.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    if (path.includes(`dataUrl=${getShareExtensionKey()}`)) return "/";
    return path;
  } catch {
    return "/";
  }
}
