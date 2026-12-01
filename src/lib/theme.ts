"use client";
import { useEffect, useState } from "react";

export type ThemeMode = "auto" | "light" | "dark";
const KEY = "chordbook.theme";


function apply(mode: ThemeMode) {
  const el = document.documentElement;
  if (mode === "auto") {
    // Leave any theme the host (e.g. Claude's viewer) set; otherwise follow the system.
    if (el.dataset.theme && el.dataset.themeOwner === "app") delete el.dataset.theme;
  } else {
    el.dataset.theme = mode;
    el.dataset.themeOwner = "app";
  }
}

export function useTheme(): [ThemeMode, (m: ThemeMode) => void] {
  const [mode, setMode] = useState<ThemeMode>("auto");
  useEffect(() => {
    try {
      const t = localStorage.getItem(KEY);
      if (t === "light" || t === "dark") {
        setMode(t);
        apply(t);
        return;
      }
    } catch {}
  }, []);
  const set = (m: ThemeMode) => {
    setMode(m);
    apply(m);
    try {
      if (m === "auto") localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, m);
    } catch {}
  };
  return [mode, set];
}
