import { useCallback, useState } from 'react';

export interface PaneWidthLimits {
  /** The width until the user changes it, and after a double-click on the divider. */
  initial: number;
  min: number;
  max: number;
}

function loadWidth(storageKey: string): number | null {
  try {
    const stored = Number(localStorage.getItem(storageKey));
    return Number.isFinite(stored) && stored > 0 ? stored : null;
  } catch {
    return null;
  }
}

function saveWidth(storageKey: string, width: number | null) {
  try {
    if (width == null) localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey, String(width));
  } catch {
    // Without storage the width lasts until the page is left.
  }
}

/** The width in pixels of a pane the user resizes with a `PaneResizer`, kept per browser under `storageKey`. */
export function usePaneWidth(storageKey: string, { initial, min, max }: PaneWidthLimits) {
  const [chosen, setChosen] = useState<number | null>(() => loadWidth(storageKey));
  const [dragging, setDragging] = useState(false);

  /** `persist` is false while dragging, so only the final width is stored; null goes back to the initial width. */
  const change = useCallback(
    (next: number | null, persist: boolean) => {
      const width = next == null ? null : Math.round(Math.min(max, Math.max(min, next)));
      setChosen(width);
      if (persist) saveWidth(storageKey, width);
    },
    [storageKey, min, max],
  );

  return {
    width: Math.min(max, Math.max(min, chosen ?? initial)),
    min,
    max,
    change,
    dragging,
    setDragging,
  };
}

export type PaneWidthState = ReturnType<typeof usePaneWidth>;
