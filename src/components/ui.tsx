"use client";
import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";

type Variant = "primary" | "ghost" | "soft" | "danger";

export function Btn({
  variant = "soft",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const v = {
    primary: "bg-accent text-black hover:bg-accent-hover font-semibold",
    soft: "bg-zinc-200/70 hover:bg-zinc-300 dark:bg-night-3 dark:hover:bg-zinc-700",
    ghost: "hover:bg-zinc-200/70 dark:hover:bg-night-3",
    danger: "bg-red-600/90 text-white hover:bg-red-600",
  }[variant];
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm transition disabled:opacity-40 ${v} ${className}`}
    />
  );
}

export function TopBar({ left, title, right }: { left?: ReactNode; title?: ReactNode; right?: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-night-3 dark:bg-night/90">
      <div className="mx-auto flex max-w-3xl items-center gap-2 px-3 py-2">
        {left}
        <div className="min-w-0 flex-1 truncate font-semibold">{title}</div>
        {right}
      </div>
    </header>
  );
}

export const inputCls =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-accent dark:border-zinc-700 dark:bg-night-2";

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</span>
      {children}
    </label>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700">{children}</div>;
}

export const Icon = {
  back: <span aria-hidden className="text-lg leading-none">‹</span>,
  up: <span aria-hidden>↑</span>,
  down: <span aria-hidden>↓</span>,
  x: <span aria-hidden>✕</span>,
  plus: <span aria-hidden className="text-base leading-none">＋</span>,
};

// ---------- In-page dialogs (browser confirm/alert are blocked in artifacts) ----------
type DialogReq = { message: string; okLabel: string; cancelLabel?: string; danger?: boolean; resolve: (v: boolean) => void };
let dialogSet: ((d: DialogReq | null) => void) | null = null;

export function askConfirm(message: string, opts: { okLabel?: string; cancelLabel?: string; danger?: boolean } = {}) {
  return new Promise<boolean>((resolve) => {
    if (!dialogSet) return resolve(true);
    dialogSet({ message, okLabel: opts.okLabel ?? "OK", cancelLabel: opts.cancelLabel ?? "Cancel", danger: opts.danger, resolve });
  });
}
export function notify(message: string) {
  return new Promise<boolean>((resolve) => {
    if (!dialogSet) return resolve(true);
    dialogSet({ message, okLabel: "OK", resolve });
  });
}

export function DialogHost() {
  const [d, setD] = useState<DialogReq | null>(null);
  useEffect(() => {
    dialogSet = setD;
    return () => {
      dialogSet = null;
    };
  }, []);
  if (!d) return null;
  const close = (v: boolean) => {
    setD(null);
    d.resolve(v);
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" onClick={() => close(false)}>
      <div role="dialog" className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl dark:bg-night-2" onClick={(e) => e.stopPropagation()}>
        <p className="whitespace-pre-wrap text-[15px]">{d.message}</p>
        <div className="mt-5 flex justify-end gap-2">
          {d.cancelLabel && <Btn onClick={() => close(false)}>{d.cancelLabel}</Btn>}
          <Btn variant={d.danger ? "danger" : "primary"} autoFocus onClick={() => close(true)}>
            {d.okLabel}
          </Btn>
        </div>
      </div>
    </div>
  );
}

// ---------- Light / dark toggle ----------
export function ThemeToggle({ mode, onChange }: { mode: "auto" | "light" | "dark"; onChange: (m: "auto" | "light" | "dark") => void }) {
  const next = mode === "auto" ? "dark" : mode === "dark" ? "light" : "auto";
  const label = mode === "auto" ? "Theme: auto" : mode === "dark" ? "Theme: dark" : "Theme: light";
  return (
    <button
      onClick={() => onChange(next)}
      title={`${label} (tap to change)`}
      aria-label={label}
      className="flex h-9 items-center gap-1.5 rounded-full border border-zinc-300 px-3 text-xs dark:border-night-3"
    >
      <span aria-hidden>{mode === "auto" ? "◐" : mode === "dark" ? "☾" : "☀"}</span>
      <span className="capitalize">{mode}</span>
    </button>
  );
}
