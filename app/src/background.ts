import { requireOptionalNativeModule } from "expo";
import { AppRegistry, AppState, PermissionsAndroid, Platform } from "react-native";

// Keeps the queue running after the person leaves the app (Android only).
// The native side is modules/reelbrain-keep-alive: a foreground service that runs the task below.

type Native = {
  start(text: string): boolean;
  stop(): void;
  notifyDone(title: string, text: string): void;
  clearDone(): void;
};

const native: Native | null =
  Platform.OS === "android" ? requireOptionalNativeModule<Native>("ReelbrainKeepAlive") : null;

let busy = false;
let lastText = "";
let waiters: (() => void)[] = [];

/** Android runs this while the service is up. It ends when the queue is empty, and the service then stops. */
export function registerQueueTask() {
  if (Platform.OS !== "android") return;
  AppRegistry.registerHeadlessTask("ReelbrainQueue", () => async () => {
    if (!busy) return;
    await new Promise<void>((resolve) => waiters.push(resolve));
  });
}

/** Call with a short status while work is waiting or running. */
export function keepAlive(text: string) {
  if (!native) return;
  busy = true;
  if (text === lastText) return;
  lastText = text;
  native.start(text);
}

/** Call when the queue is empty. Tells the person if they are in another app. */
export function queueIdle(ready: number) {
  if (!native || !busy) return;
  busy = false;
  lastText = "";
  const done = waiters;
  waiters = [];
  done.forEach((resolve) => resolve());
  native.stop();
  if (ready > 0 && AppState.currentState !== "active") {
    native.notifyDone(
      ready === 1 ? "1 summary is ready" : `${ready} summaries are ready`,
      "Tap to review and save.",
    );
  }
}

export function clearDoneNotice() {
  native?.clearDone();
}

/** Android 13 and later ask before showing notifications. Work continues without it. */
export async function askForNotifications() {
  if (Platform.OS !== "android" || Number(Platform.Version) < 33) return;
  try {
    await PermissionsAndroid.request("android.permission.POST_NOTIFICATIONS" as never);
  } catch {
    // The person can allow it later in system settings.
  }
}
