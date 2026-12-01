"use client";
import { useMemo, useState } from "react";
import { newSong, uid } from "@/lib/db";
import { deleteSong, getSongs, putSong, useStore } from "@/lib/store";
import { IS_ARTIFACT } from "@/lib/target";
import { guessKey, parseSongText, transposeKey } from "@/lib/chords";
import { go } from "@/lib/router";
import { Btn, Empty, Icon, inputCls } from "./ui";

export function Library() {
  const songs = useStore(getSongs);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; id?: string } | null>(null);

  const [sheet, setSheet] = useState<string | null>(null);

  const saveText = async (text: string) => {
    const p = parseSongText(text, uid);
    if (!p.sections.length) {
      setToast({ text: "No chords found in that text. Copy the whole song and try again." });
      return false;
    }
    const song = newSong({
      title: p.title || "Untitled (pasted)",
      artist: p.artist || "",
      key: p.key || guessKey(p.sections),
      capo: p.capo || 0,
      bpm: p.bpm,
      sections: p.sections,
      arrangement: p.arrangement,
      categories: cat ? [cat] : [],
    });
    await putSong(song);
    setToast({ text: `Added “${song.title}”${cat ? ` to ${cat}` : ""}`, id: song.id });
    return true;
  };

  const pasteSong = async () => {
    if (IS_ARTIFACT) return setSheet(""); // clipboard reads are blocked in artifacts
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) return void (await saveText(text));
    } catch {}
    setSheet("");
  };

  const categories = useMemo(() => {
    const s = new Set<string>();
    songs?.forEach((x) => x.categories.forEach((c) => s.add(c)));
    return [...s].sort((a, b) => a.localeCompare(b));
  }, [songs]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (songs ?? []).filter(
      (s) =>
        (!cat || s.categories.includes(cat)) &&
        (!needle ||
          s.title.toLowerCase().includes(needle) ||
          s.artist.toLowerCase().includes(needle) ||
          s.sections.some((x) => x.content.toLowerCase().includes(needle))),
    );
  }, [songs, q, cat]);

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input className={inputCls} placeholder="Search title, artist, lyrics…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Btn variant="primary" className="whitespace-nowrap" onClick={pasteSong} title="Create a song from what you copied">
          📋 Paste
        </Btn>
        <Btn onClick={() => go("new")} aria-label="New song">
          {Icon.plus}
        </Btn>
      </div>

      {categories.length > 0 && (
        <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1">
          <Chip active={!cat} onClick={() => setCat(null)}>All</Chip>
          {categories.map((c) => (
            <Chip key={c} active={cat === c} onClick={() => setCat(cat === c ? null : c)}>
              {c}
            </Chip>
          ))}
        </div>
      )}

      {toast && (
        <div className="flex items-center gap-2 rounded-xl bg-amber-500/15 px-3 py-2 text-sm">
          <span className="flex-1">{toast.text}</span>
          {toast.id && (
            <>
              <Btn className="!py-1" onClick={() => go(`song/${toast.id}`)}>Open</Btn>
              <Btn className="!py-1" onClick={() => go(`edit/${toast.id}`)}>Edit</Btn>
              <Btn variant="ghost" className="!py-1" onClick={async () => { await deleteSong(toast.id!); setToast({ text: "Removed." }); }}>Undo</Btn>
            </>
          )}
          <button onClick={() => setToast(null)} className="px-1 text-zinc-500">✕</button>
        </div>
      )}

      {sheet != null && (
        <div className="space-y-2 rounded-xl border border-amber-500/50 bg-amber-500/5 p-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">Paste a song{cat ? ` into ${cat}` : ""}</span>
            <button onClick={() => setSheet(null)} className="px-1 text-zinc-500" aria-label="Close">✕</button>
          </div>
          <textarea
            autoFocus
            className={`${inputCls} h-40 font-mono text-xs`}
            placeholder="Tap here, then Paste the song you copied"
            value={sheet}
            onChange={(e) => setSheet(e.target.value)}
          />
          <div className="flex gap-2">
            <Btn variant="primary" disabled={!sheet.trim()} onClick={async () => (await saveText(sheet)) && setSheet("")}>
              Save &amp; paste next
            </Btn>
            <Btn disabled={!sheet.trim()} onClick={async () => (await saveText(sheet)) && setSheet(null)}>Save &amp; close</Btn>
          </div>
        </div>
      )}

      {songs && !list.length && <Empty>{songs.length ? "No songs match." : "No songs yet. Copy a song’s chords, then tap “📋 Paste”."}</Empty>}

      <ul className="divide-y divide-zinc-200 overflow-hidden rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
        {list.map((s) => (
          <li key={s.id}>
            <button onClick={() => go(`song/${s.id}`)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-zinc-100 dark:hover:bg-zinc-900">
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{s.title || "Untitled"}</div>
                <div className="truncate text-xs text-zinc-500">
                  {s.artist}
                  {s.categories.length > 0 && <span className="ml-1 text-zinc-400">· {s.categories.join(", ")}</span>}
                </div>
              </div>
              {s.key && <span className="rounded-md bg-sky-500/10 px-2 py-0.5 font-mono text-xs font-bold text-sky-600 dark:text-sky-400">{transposeKey(s.key, s.transpose, s.preferFlats)}</span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Chip({ active, children, onClick }: { active?: boolean; children: React.ReactNode; onClick?: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 rounded-full border px-3 py-1 text-xs ${
        active ? "border-amber-500 bg-amber-500 text-black" : "border-zinc-300 dark:border-zinc-700"
      }`}
    >
      {children}
    </button>
  );
}
