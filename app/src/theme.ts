import { useColorScheme } from "react-native";

const light = {
  bg: "#F6F3EE",
  card: "#FFFFFF",
  text: "#1A1714",
  muted: "#6E665E",
  border: "#E4DDD3",
  accent: "#D9480F",
  accentText: "#FFFFFF",
  soft: "#FBE9DF",
  danger: "#C92A2A",
  ok: "#2B8A3E",
};

const dark: typeof light = {
  bg: "#14110F",
  card: "#1F1B18",
  text: "#F3EEE8",
  muted: "#A39A90",
  border: "#2F2925",
  accent: "#FF6B2C",
  accentText: "#14110F",
  soft: "#3A2418",
  danger: "#FF6B6B",
  ok: "#69DB7C",
};

export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === "dark" ? dark : light;
}

export const space = (n: number) => n * 4;
