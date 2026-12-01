"use client";
import { useEffect, useRef, useState } from "react";
import { guessKey, transposeKey } from "@/lib/chords";
import { uid } from "@/lib/db";
import { getSetlist, getSetlists, putSetlist, updateSetlist, updateSong, useStore, getSong } from "@/lib/store";
import { usePrefs } from "@/lib/prefs";
import { back, go } from "@/lib/router";
import { SongSheet } from "./SongSheet";
import { Btn, Icon, TopBar, inputCls } from "./ui";

export function SongView({ id, setlistId, index }: { id: string; setlistId?: string; index?: number }) {
  const song = useStore(() => getSong(id) ?? null);
  const setlist = useStore(() => (setlistId ? getSetlist(setlistId) : undefined));
  const [prefs, setPrefs] = usePrefs();
  const [scrolling, setScrolling] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [showTools, setShowTools] = useState(false);

  const item = setlist && index != null ? setlist.items[index] : undefined;
  const steps = item?.transpose ?? song?.transpose ?? 0;
  const flats = song?.preferFlats ?? false;

  // Autoscroll
  const raf = useRef<number>(0);
  useEffect(() => {
    if (!scrolling) return;
    let last = performance.now();
    let acc = 0;
    const tick = (t: number) => {
      acc += ((t - last) / 1000) * prefs.scrollSpeed;
      last = t;
      if (acc >= 1) {
        window.scrollBy(0, Math.floor(acc));
        acc -= Math.floor(acc);
      }
      if (window.innerHeight + window.scrollY >= document.body.scrollHeight - 2) setScrolling(false);
      else raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [scrolling, prefs.scrollSpeed]);

  if (song === undefined) return null;
  if (!song)
    return (
      <div className="p-6 text-center">
        Song not found. <button className="underline" onClick={() => go("")}>Back to library</button>
      </div>
    );

  const setSteps = async (n: number) => {
    const v = ((n % 12) + 12) % 12 > 6 ? (((n % 12) + 12) % 12) - 12 : ((n % 12) + 12) % 12; // keep in -5..+6
    if (setlist && index != null) {
      const items = setlist.items.map((it, i) => (i === index ? { ...it, transpose: v } : it));
      await updateSetlist(setlist.id, { items });
    } else {
      await updateSong(song.id, { transpose: v });
    }
  };

  const origKey = song.key || guessKey(song.sections);
  const curKey = transposeKey(origKey, steps, flats);
  const total = setlist?.items.length ?? 0;
  const goItem = (i: number) => setlist && go(`play/${setlist.id}/${i}`, { replace: true });

  return (
    <div>
      <TopBar
        left={<Btn variant="ghost" onClick={() => back(setlistId ? `setlist/${setlistId}` : "")}>{Icon.back}</Btn>}
        title={
          <div className="leading-tight">
            <div className="truncate">{song.title || "Untitled"}</div>
            <div className="truncate text-xs font-normal text-zinc-500">
              {song.artist}
              {setlist && ` · ${setlist.name} ${index! + 1}/${total}`}
            </div>
          </div>
        }
        right={
          <>
            <Btn variant="ghost" onClick={() => setShowAdd(true)} title="Add to setlist">＋ Set</Btn>
            <Btn variant="ghost" onClick={() => go(`edit/${song.id}`)}>Edit</Btn>
          </>
        }
      />

      {/* Controls */}
      <div className="sticky top-[57px] z-10 border-b border-zinc-200 bg-zinc-50/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2 px-3 py-2 text-sm">
          <div className="flex items-center gap-1 rounded-lg bg-white p-0.5 dark:bg-zinc-800">
            <Btn variant="ghost" className="!px-2.5" onClick={() => setSteps(steps - 1)} aria-label="Transpose down">−</Btn>
            <div className="min-w-16 text-center">
              <div className="font-mono font-bold text-sky-600 dark:text-sky-400">{curKey || "Key"}</div>
              <div className="text-[10px] text-zinc-500">{steps > 0 ? `+${steps}` : steps}</div>
            </div>
            <Btn variant="ghost" className="!px-2.5" onClick={() => setSteps(steps + 1)} aria-label="Transpose up">＋</Btn>
          </div>
          {steps !== 0 && <Btn variant="ghost" className="!px-2 text-xs" onClick={() => setSteps(0)}>Reset</Btn>}
          <Btn
            variant={flats ? "primary" : "soft"}
            className="!px-2.5"
            onClick={() => updateSong(song.id, { preferFlats: !flats })}
            title="Use flats (♭) instead of sharps (♯)"
          >
            {flats ? "♭" : "♯"}
          </Btn>
          <Btn variant={scrolling ? "primary" : "soft"} onClick={() => setScrolling(!scrolling)}>
            {scrolling ? "❚❚ Stop" : "▶ Scroll"}
          </Btn>
          <Btn variant="soft" onClick={() => setShowTools(!showTools)}>Aa</Btn>
          {song.capo > 0 && <span className="text-xs text-zinc-500">Capo {song.capo}</span>}
          {song.link && (
            <a href={song.link} target="_blank" rel="noreferrer" className="text-xs text-sky-600 underline dark:text-sky-400">
              Source ↗
            </a>
          )}
        </div>
        {showTools && (
          <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-3 px-3 pb-2 text-sm">
            <label className="flex items-center gap-2">
              Size
              <input type="range" min={11} max={30} value={prefs.fontSize} onChange={(e) => setPrefs({ fontSize: +e.target.value })} />
            </label>
            <label className="flex items-center gap-2">
              Speed
              <input type="range" min={5} max={80} value={prefs.scrollSpeed} onChange={(e) => setPrefs({ scrollSpeed: +e.target.value })} />
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={prefs.compactRepeats} onChange={(e) => setPrefs({ compactRepeats: e.target.checked })} />
              Collapse repeats
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={prefs.chordsOnly} onChange={(e) => setPrefs({ chordsOnly: e.target.checked })} />
              Chords only
            </label>
          </div>
        )}
      </div>

      <main className="mx-auto max-w-3xl px-4 py-4">
        {/* Sequence overview */}
        <div className="mb-4 flex flex-wrap gap-1 text-[11px]">
          {(song.arrangement.length ? song.arrangement : song.sections.map((s) => s.id)).map((sid, i) => {
            const s = song.sections.find((x) => x.id === sid);
            return s ? (
              <span key={i} className="rounded bg-zinc-200 px-1.5 py-0.5 dark:bg-zinc-800">{s.name}</span>
            ) : null;
          })}
        </div>

        <SongSheet song={song} steps={steps} flats={flats} fontSize={prefs.fontSize} compactRepeats={prefs.compactRepeats} chordsOnly={prefs.chordsOnly} />

        {song.notes && <p className="mt-6 whitespace-pre-wrap rounded-lg bg-zinc-100 p-3 text-sm text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">{song.notes}</p>}

        {setlist && (
          <div className="mt-8 flex gap-2 pb-8">
            <Btn className="flex-1" disabled={index === 0} onClick={() => goItem(index! - 1)}>‹ Previous</Btn>
            <Btn variant="primary" className="flex-1" disabled={index! >= total - 1} onClick={() => goItem(index! + 1)}>Next ›</Btn>
          </div>
        )}
        <div className="h-[40vh]" />
      </main>

      {showAdd && <AddToSetlist songId={song.id} onClose={() => setShowAdd(false)} />}
    </div>
  );
}

function AddToSetlist({ songId, onClose }: { songId: string; onClose: () => void }) {
  const setlists = useStore(getSetlists);
  const [name, setName] = useState("");
  const [done, setDone] = useState<string | null>(null);

  const add = async (id: string) => {
    const sl = getSetlist(id);
    if (!sl) return;
    await updateSetlist(id, { items: [...sl.items, { songId, transpose: null }] });
    setDone(sl.name);
    setTimeout(onClose, 700);
  };
  const create = async () => {
    if (!name.trim()) return;
    const now = Date.now();
    const id = uid();
    await putSetlist({ id, name: name.trim(), items: [{ songId, transpose: null }], createdAt: now, updatedAt: now });
    setDone(name.trim());
    setTimeout(onClose, 700);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div className="w-full max-w-md rounded-t-2xl bg-white p-4 dark:bg-zinc-900 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 font-semibold">{done ? `Added to “${done}” ✓` : "Add to setlist"}</div>
        {!done && (
          <>
            <div className="max-h-64 space-y-1 overflow-y-auto">
              {setlists?.map((s) => (
                <button key={s.id} onClick={() => add(s.id)} className="flex w-full justify-between rounded-lg px-3 py-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800">
                  <span>{s.name}</span>
                  <span className="text-xs text-zinc-500">
                    {s.items.length} songs{s.items.some((i) => i.songId === songId) && " · already in"}
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <input className={inputCls} placeholder="New setlist name (e.g. Sunday Service)" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && create()} />
              <Btn variant="primary" onClick={create}>Create</Btn>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
