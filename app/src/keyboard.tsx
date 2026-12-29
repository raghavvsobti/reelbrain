import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Keyboard, Platform, ScrollView, TextInput, View, type ScrollViewProps, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Android 15 and later draw apps behind the keyboard and no longer shrink them. The app makes the room itself.

/** Height of the open keyboard, without the system bar under it. 0 when closed. */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (Platform.OS === "web") {
      const v = window.visualViewport;
      if (!v) return;
      const read = () => setHeight(v.scale > 1.01 ? 0 : Math.max(0, Math.round(window.innerHeight - v.height)));
      read();
      v.addEventListener("resize", read);
      return () => v.removeEventListener("resize", read);
    }
    const ios = Platform.OS === "ios";
    const show = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", (e) => setHeight(Math.max(0, e.endCoordinates.height)));
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}

/**
 * Keeps its content above the keyboard. Use it where the bottom edge is the bottom of the screen.
 * inset: the content already leaves room for the system bar.
 */
export function KeyboardRoom({ children, style, on = true, inset = false }: { children: ReactNode; style?: ViewStyle; on?: boolean; inset?: boolean }) {
  const height = useKeyboardHeight();
  const bar = useSafeAreaInsets().bottom;
  const [now, setNow] = useState(0);
  const closed = useRef(0);
  if (!height) closed.current = now;
  // Older Android still shrinks the screen. Count what it already took, so the gap is never doubled.
  const shrunk = height ? Math.max(0, closed.current - now) : 0;
  // On iOS the keyboard height includes the system bar.
  const full = Platform.OS === "ios" ? height - (inset ? bar : 0) : height + (inset ? 0 : bar);
  const pad = on && height ? Math.max(0, full - shrunk) : 0;
  return (
    <View style={[{ flex: 1 }, style]} onLayout={(e) => setNow(e.nativeEvent.layout.height)}>
      <View style={{ flex: 1, paddingBottom: pad }}>{children}</View>
    </View>
  );
}

/** A form that shrinks above the keyboard and scrolls the box you type in into view. */
export function KeyboardForm({ children, style, ...rest }: ScrollViewProps) {
  const height = useKeyboardHeight();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const box = useRef<ComponentRef<typeof View>>(null);
  const y = useRef(0);

  const reveal = () => {
    if (!height || !box.current) return;
    box.current.measureInWindow((_x, top, _w, h) => {
      const show = (ftop: number, fh: number) => {
        const under = ftop + fh + 20 - (top + h);
        // A box taller than the space shows its top.
        const move = Math.min(under, ftop - top - 20);
        if (move > 0) scroll.current?.scrollTo({ y: y.current + move, animated: true });
      };
      if (Platform.OS === "web") {
        const r = document.activeElement?.getBoundingClientRect();
        if (r) show(r.top, r.height);
      } else TextInput.State.currentlyFocusedInput()?.measureInWindow((_fx, ftop, _fw, fh) => show(ftop, fh));
    });
  };

  return (
    <KeyboardRoom style={style as ViewStyle}>
      <View ref={box} collapsable={false} style={{ flex: 1 }} onLayout={reveal}>
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" scrollEventThrottle={32} onScroll={(e) => (y.current = e.nativeEvent.contentOffset.y)} {...rest}>
          {children}
        </ScrollView>
      </View>
    </KeyboardRoom>
  );
}
