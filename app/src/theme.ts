import { createContext, useContext } from "react";
import { Platform, useColorScheme, type ViewStyle } from "react-native";
import type { ThemeMode } from "./types";

const light = {
  bg: "#FAF7F2",
  card: "#FFFFFF",
  /** A quiet fill for table headers, input wells and pills. */
  sub: "#F2EDE5",
  text: "#1C1917",
  muted: "#78716C",
  border: "#E7E0D6",
  accent: "#E0520E",
  accentText: "#FFFFFF",
  soft: "#FFF0E5",
  danger: "#C92A2A",
  dangerSoft: "#FDECEC",
  ok: "#2F9E44",
  okSoft: "#E9F7EC",
  youtube: "#E03131",
  instagram: "#C2255C",
  file: "#1971C2",
  note: "#6B5B4D",
  shadow: "#3A2A1A",
};

const dark: typeof light = {
  bg: "#12100E",
  card: "#1D1A17",
  sub: "#27231F",
  text: "#F5F0EA",
  muted: "#A8A098",
  border: "#322C27",
  accent: "#FF7A3D",
  accentText: "#1A0E06",
  soft: "#3A2316",
  danger: "#FF6B6B",
  dangerSoft: "#3A1B1B",
  ok: "#69DB7C",
  okSoft: "#1B3322",
  youtube: "#FF6B6B",
  instagram: "#F783AC",
  file: "#74C0FC",
  note: "#C9BBAA",
  shadow: "#000000",
};

export type Theme = typeof light;

/** The choice from Settings. "system" follows the phone. */
export const ThemeChoice = createContext<ThemeMode>("system");

export function useDark(): boolean {
  const phone = useColorScheme();
  const choice = useContext(ThemeChoice);
  return choice === "system" ? phone === "dark" : choice === "dark";
}

export function useTheme(): Theme {
  return useDark() ? dark : light;
}

export const space = (n: number) => n * 4;

export const radius = { sm: 10, md: 14, lg: 20, pill: 999 };

/** A soft lift for cards and the floating button. */
export function lift(t: Theme, level: 1 | 2 = 1): ViewStyle {
  if (Platform.OS === "android") return { elevation: level === 1 ? 1 : 6 };
  return {
    shadowColor: t.shadow,
    shadowOpacity: level === 1 ? 0.06 : 0.22,
    shadowRadius: level === 1 ? 8 : 14,
    shadowOffset: { width: 0, height: level === 1 ? 2 : 6 },
  };
}
