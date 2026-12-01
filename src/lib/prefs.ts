"use client";
import { useEffect, useState } from "react";

export interface ViewPrefs {
  fontSize: number;
  compactRepeats: boolean;
  chordsOnly: boolean;
  scrollSpeed: number; // px per second
}

const DEFAULTS: ViewPrefs = { fontSize: 16, compactRepeats: false, chordsOnly: false, scrollSpeed: 20 };
const KEY = "chordbook.prefs";

export function usePrefs(): [ViewPrefs, (p: Partial<ViewPrefs>) => void] {
  const [prefs, setPrefs] = useState<ViewPrefs>(DEFAULTS);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setPrefs({ ...DEFAULTS, ...JSON.parse(raw) });
    } catch {}
  }, []);
  const update = (p: Partial<ViewPrefs>) =>
    setPrefs((cur) => {
      const next = { ...cur, ...p };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  return [prefs, update];
}
