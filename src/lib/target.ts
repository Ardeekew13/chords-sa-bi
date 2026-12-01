// "artifact" when built as a Claude artifact (Vite single-file build), otherwise the PWA.
export const IS_ARTIFACT = process.env.NEXT_PUBLIC_TARGET === "artifact";

type ClaudeRuntime = { use: (name: string) => Promise<unknown> };
export function claudeRuntime(): ClaudeRuntime | null {
  if (typeof window === "undefined") return null;
  return ((window as unknown as { claude?: ClaudeRuntime }).claude) ?? null;
}

/** Wait for window.claude (injected by the artifact viewer). */
export async function getCapability<T>(name: string, timeoutMs = 10000): Promise<T | null> {
  const start = Date.now();
  while (!claudeRuntime() && Date.now() - start < timeoutMs) await new Promise((r) => setTimeout(r, 100));
  const c = claudeRuntime();
  if (!c) return null;
  try {
    return (await c.use(name)) as T | null;
  } catch {
    return null;
  }
}
