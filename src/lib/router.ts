"use client";
import { useEffect, useState } from "react";
import { IS_ARTIFACT } from "./target";

export interface Route {
  path: string[]; // e.g. ["song", "abc123"]
  query: URLSearchParams;
}

function parseStr(raw: string): Route {
  const [p, q] = raw.replace(/^#?\/?/, "").split("?");
  return { path: p ? p.split("/").filter(Boolean).map(decodeURIComponent) : [], query: new URLSearchParams(q || "") };
}

// Artifact viewers don't pass #/paths through, so keep an in-memory stack there.
const stack: string[] = [""];
const subs = new Set<() => void>();
const current = () => (IS_ARTIFACT ? stack[stack.length - 1] : typeof window === "undefined" ? "" : window.location.hash);

export function useHashRoute(): Route | null {
  const [route, setRoute] = useState<Route | null>(null);
  useEffect(() => {
    const on = () => {
      setRoute(parseStr(current()));
      window.scrollTo(0, 0);
    };
    on();
    if (IS_ARTIFACT) {
      subs.add(on);
      return () => void subs.delete(on);
    }
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

let depth = 0;

export function go(path: string, opts: { replace?: boolean } = {}) {
  const clean = path.replace(/^\/+/, "");
  if (IS_ARTIFACT) {
    if (opts.replace) stack[stack.length - 1] = clean;
    else stack.push(clean);
    subs.forEach((f) => f());
    return;
  }
  if (!opts.replace) depth++;
  const hash = "#/" + clean;
  if (opts.replace) {
    history.replaceState(null, "", hash);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  } else {
    window.location.hash = hash;
  }
}

export function back(fallback = "") {
  if (IS_ARTIFACT) {
    if (stack.length > 1) stack.pop();
    else stack[0] = fallback;
    subs.forEach((f) => f());
    return;
  }
  if (depth > 0) {
    depth--;
    history.back();
  } else go(fallback, { replace: true });
}
