"use client";
import { useEffect, useState } from "react";
import { guessKey, parseSongText } from "@/lib/chords";
import { newSong, uid } from "@/lib/db";
import { getSetlist, getSongs, isReady, putSong, startStore, useStore, useSyncStatus } from "@/lib/store";
import { IS_ARTIFACT } from "@/lib/target";
import { DialogHost, ThemeToggle } from "./ui";
import { useTheme } from "@/lib/theme";
import { go, useHashRoute } from "@/lib/router";
import { SAMPLE_SONG } from "@/lib/sample";
import { Library } from "./Library";
import { SetlistList, SetlistView } from "./Setlists";
import { Settings } from "./Settings";
import { SongEditor } from "./SongEditor";
import { SongView } from "./SongView";

async function seedOnce() {
  while (!isReady()) await new Promise((r) => setTimeout(r, 200));
  try {
    if (localStorage.getItem("chordbook.seeded")) return;
    localStorage.setItem("chordbook.seeded", "1");
  } catch {}
  if (getSongs().length > 0) return;
  const p = parseSongText(SAMPLE_SONG, uid);
  await putSong(
    newSong({ title: p.title!, artist: p.artist!, key: p.key || guessKey(p.sections), categories: ["Hymns"], sections: p.sections, arrangement: p.arrangement }),
  );
}

export default function App() {
  const route = useHashRoute();

  useEffect(() => {
    startStore();
    seedOnce();
    if (!IS_ARTIFACT && "serviceWorker" in navigator && location.hostname !== "localhost") {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    }
  }, []);

  if (!route) return null;
  return (
    <>
      <SyncBanner />
      <Routes path={route.path} />
      <DialogHost />
    </>
  );
}

function SyncBanner() {
  const s = useSyncStatus();
  if (!s.note) return null;
  return <div className="bg-accent/20 px-3 py-1.5 text-center text-xs">{s.note}</div>;
}

function Routes({ path }: { path: string[] }) {
  const [p0, p1, p2] = path;
  const [theme, setTheme] = useTheme();

  if (p0 === "song" && p1) return <SongView id={p1} />;
  if (p0 === "play" && p1) return <PlaySetlist setlistId={p1} index={+(p2 || 0)} />;
  if (p0 === "edit" && p1) return <SongEditor key={p1} id={p1} />;
  if (p0 === "new") return <SongEditor key="new" />;
  if (p0 === "setlist" && p1) return <SetlistView id={p1} />;

  const tab = p0 === "setlists" ? "setlists" : p0 === "settings" ? "settings" : "songs";
  return (
    <div className="mx-auto w-full max-w-3xl">
      <header className="sticky top-0 z-20 bg-white/90 px-3 pt-3 backdrop-blur dark:bg-night/90">
        <div className="mb-2 flex items-center gap-2">
          <span className="text-xl">🎸</span>
          <h1 className="text-lg font-bold">Chordbook</h1>
          <OfflineBadge />
          <div className="ml-auto">
            <ThemeToggle mode={theme} onChange={setTheme} />
          </div>
        </div>
        <nav className="flex gap-1 border-b border-zinc-200 dark:border-night-3">
          {[
            ["songs", "Songs", ""],
            ["setlists", "Setlists", "setlists"],
            ["settings", "Backup", "settings"],
          ].map(([k, label, path]) => (
            <button
              key={k}
              onClick={() => go(path, { replace: true })}
              className={`-mb-px border-b-2 px-4 py-2 text-sm ${tab === k ? "border-accent font-semibold" : "border-transparent text-zinc-500"}`}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>
      <main className="px-3 py-3">
        {tab === "songs" && <Library />}
        {tab === "setlists" && <SetlistList />}
        {tab === "settings" && <Settings />}
      </main>
    </div>
  );
}

function PlaySetlist({ setlistId, index }: { setlistId: string; index: number }) {
  const setlist = useStore(() => getSetlist(setlistId) ?? null);
  if (setlist === undefined) return null;
  const item = setlist?.items[index];
  if (!item) return <div className="p-6 text-center">Nothing to play.</div>;
  return <SongView key={index} id={item.songId} setlistId={setlistId} index={index} />;
}

function OfflineBadge() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const f = () => setOnline(navigator.onLine);
    f();
    window.addEventListener("online", f);
    window.addEventListener("offline", f);
    return () => {
      window.removeEventListener("online", f);
      window.removeEventListener("offline", f);
    };
  }, []);
  if (online) return null;
  return <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-xs dark:bg-night-3">Offline ✓</span>;
}
