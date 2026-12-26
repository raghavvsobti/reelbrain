import { createElement, useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { loadPage, mayOpen, pageDocument } from "../page";
import { useDark } from "../theme";
import type { NoteStyle } from "../types";

type Props = { id: string; style: string; look: NoteStyle["look"]; version: number; links: string[]; /** Room for the clock and camera, in points. */ top?: number; /** The reader scrolls down (false) or up (true). */ onBar?: (show: boolean) => void; onMissing?: () => void };

/** The browser version of PageView: a sandboxed frame. */
export function PageView({ id, style, look, version, links, top = 0, onBar, onMissing }: Props) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  const barRef = useRef(onBar);
  barRef.current = onBar;
  const dark = useDark();
  const [body, setBody] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    setBody(null);
    loadPage(id, style).then((h) => on && (h ? setBody(h) : onMissing?.()));
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, style, version]);
  useEffect(() => {
    const hear = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      try {
        const { open, bar } = JSON.parse(e.data);
        if (typeof bar === "boolean") barRef.current?.(bar);
        if (mayOpen(open, links)) window.open(open, "_blank", "noopener");
      } catch {
        // Not one of our messages.
      }
    };
    window.addEventListener("message", hear);
    return () => window.removeEventListener("message", hear);
  }, [links]);
  const html = useMemo(() => (body ? pageDocument(body, look, top, dark) : ""), [body, look, top, dark]);
  return (
    <View style={{ flex: 1 }}>
      {html ? createElement("iframe", { ref: frame, srcDoc: html, sandbox: "allow-scripts", title: "Note page", style: { flex: 1, width: "100%", height: "100%", border: 0 } }) : null}
    </View>
  );
}
