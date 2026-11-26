"use client";

import { useEffect, useRef } from "react";

/**
 * Mounts an Observable Plot (or any function returning an Element) into a div
 * and replaces it whenever the dependencies change.
 */
export function usePlot(build: (width: number) => Element, deps: unknown[]) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let lastWidth = -1;
    const render = () => {
      const width = Math.max(320, Math.min(el.clientWidth || 640, 960));
      if (width === lastWidth) return; // only re-render on width changes (avoids height feedback loops)
      lastWidth = width;
      el.replaceChildren(build(width));
    };
    render();
    const ro = new ResizeObserver(() => render());
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}
