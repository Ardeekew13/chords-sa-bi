"use client";
import { useMemo, useState } from "react";
import { guessKey, transposeKey } from "@/lib/chords";
import { uid, type Setlist } from "@/lib/db";
import { askConfirm } from "./ui";
import { deleteSetlist, getSetlist, getSetlists, getSongs, putSetlist, updateSetlist, useStore } from "@/lib/store";
import { back, go } from "@/lib/router";
import { Btn, Empty, Icon, TopBar, inputCls } from "./ui";

export function SetlistList() {
  const setlists = useStore(getSetlists);
  const [name, setName] = useState("");

  const create = async () => {
    if (!name.trim()) return;
    const now = Date.now();
    const id = uid();
    await putSetlist({ id, name: name.trim(), items: [], createdAt: now, updatedAt: now });
    setName("");
    go(`setlist/${id}`);
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input className={inputCls} placeholder="New setlist (e.g. Sunday Service, Wedding Gig)" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && create()} />
        <Btn variant="primary" onClick={create}>{Icon.plus} Create</Btn>
      </div>
      {setlists && !setlists.length && <Empty>No setlists yet. Create one, then add songs to it.</Empty>}
      <ul className="divide-y divide-zinc-200 overflow-hidden rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
        {setlists?.map((s) => (
          <li key={s.id}>
            <button onClick={() => go(`setlist/${s.id}`)} className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-zinc-100 dark:hover:bg-zinc-900">
              <div>
                <div className="font-medium">{s.name}</div>
                {s.date && <div className="text-xs text-zinc-500">{s.date}</div>}
              </div>
              <span className="text-xs text-zinc-500">{s.items.length} songs</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SetlistView({ id }: { id: string }) {
  const setlist = useStore(() => getSetlist(id) ?? null);
  const songs = useStore(getSongs);
  const [picking, setPicking] = useState(false);
  const [q, setQ] = useState("");
  const [renaming, setRenaming] = useState(false);

  const byId = useMemo(() => new Map((songs ?? []).map((s) => [s.id, s])), [songs]);
  const pickList = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (songs ?? [])
      .filter((s) => !n || s.title.toLowerCase().includes(n) || s.artist.toLowerCase().includes(n) || s.categories.some((c) => c.toLowerCase().includes(n)))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [songs, q]);

  if (setlist === undefined) return null;
  if (!setlist) return <div className="p-6 text-center">Setlist not found.</div>;

  const save = (p: Partial<Setlist>) => updateSetlist(id, p);
  const move = (from: number, to: number) => {
    if (to < 0 || to >= setlist.items.length) return;
    const items = [...setlist.items];
    const [x] = items.splice(from, 1);
    items.splice(to, 0, x);
    save({ items });
  };

  return (
    <div>
      <TopBar
        left={<Btn variant="ghost" onClick={() => back("setlists")}>{Icon.back}</Btn>}
        title={
          renaming ? (
            <input autoFocus className={inputCls} defaultValue={setlist.name} onBlur={(e) => (save({ name: e.target.value.trim() || setlist.name }), setRenaming(false))} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />
          ) : (
            <button onClick={() => setRenaming(true)} className="truncate">{setlist.name} <span className="text-xs text-zinc-400">✎</span></button>
          )
        }
        right={
          <Btn variant="primary" disabled={!setlist.items.length} onClick={() => go(`play/${id}/0`)}>
            ▶ Play
          </Btn>
        }
      />
      <main className="mx-auto max-w-3xl space-y-3 px-3 py-4">
        <div className="flex items-center gap-2 text-sm">
          <span className="text-zinc-500">Date</span>
          <input type="date" className={`${inputCls} !w-auto`} value={setlist.date ?? ""} onChange={(e) => save({ date: e.target.value })} />
        </div>

        {!setlist.items.length && <Empty>No songs yet. Tap “Add songs”.</Empty>}

        <ol className="space-y-1.5">
          {setlist.items.map((it, i) => {
            const s = byId.get(it.songId);
            if (!s) return null;
            const steps = it.transpose ?? s.transpose;
            const key = transposeKey(s.key || guessKey(s.sections), steps, s.preferFlats);
            return (
              <li key={i + it.songId} className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-2 py-2 dark:border-zinc-800 dark:bg-zinc-900">
                <span className="w-5 text-right text-xs text-zinc-400">{i + 1}</span>
                <button className="min-w-0 flex-1 text-left" onClick={() => go(`play/${id}/${i}`)}>
                  <div className="truncate font-medium">{s.title}</div>
                  <div className="truncate text-xs text-zinc-500">{s.artist}</div>
                </button>
                <div className="flex items-center rounded-lg bg-zinc-100 dark:bg-zinc-800">
                  <button className="px-2 py-1" onClick={() => save({ items: setlist.items.map((x, j) => (j === i ? { ...x, transpose: steps - 1 } : x)) })}>−</button>
                  <span className="min-w-8 text-center font-mono text-xs font-bold text-sky-600 dark:text-sky-400">{key || "–"}</span>
                  <button className="px-2 py-1" onClick={() => save({ items: setlist.items.map((x, j) => (j === i ? { ...x, transpose: steps + 1 } : x)) })}>＋</button>
                </div>
                <Btn variant="ghost" className="!px-1.5 !py-1" disabled={i === 0} onClick={() => move(i, i - 1)}>{Icon.up}</Btn>
                <Btn variant="ghost" className="!px-1.5 !py-1" disabled={i === setlist.items.length - 1} onClick={() => move(i, i + 1)}>{Icon.down}</Btn>
                <Btn variant="ghost" className="!px-1.5 !py-1 text-red-500" onClick={() => save({ items: setlist.items.filter((_, j) => j !== i) })}>{Icon.x}</Btn>
              </li>
            );
          })}
        </ol>

        <Btn className="w-full" onClick={() => setPicking(true)}>{Icon.plus} Add songs</Btn>
        <Btn
          variant="ghost"
          className="w-full text-red-500"
          onClick={async () => {
            if (await askConfirm(`Delete setlist “${setlist.name}”? Songs are kept.`, { okLabel: "Delete", danger: true })) {
              await deleteSetlist(id);
              go("setlists", { replace: true });
            }
          }}
        >
          Delete setlist
        </Btn>
      </main>

      {picking && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={() => setPicking(false)}>
          <div className="flex max-h-[85vh] w-full max-w-md flex-col rounded-t-2xl bg-white p-4 dark:bg-zinc-900 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold">Add songs</span>
              <Btn variant="primary" onClick={() => setPicking(false)}>Done</Btn>
            </div>
            <input autoFocus className={`${inputCls} mb-2`} placeholder="Search songs or categories…" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="flex-1 space-y-1 overflow-y-auto">
              {pickList.map((s) => {
                const count = setlist.items.filter((i) => i.songId === s.id).length;
                return (
                  <button
                    key={s.id}
                    onClick={() => save({ items: [...setlist.items, { songId: s.id, transpose: null }] })}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <span className="min-w-0">
                      <span className="block truncate">{s.title}</span>
                      <span className="block truncate text-xs text-zinc-500">{[s.artist, ...s.categories].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className={`text-sm ${count ? "text-amber-500" : "text-zinc-400"}`}>{count ? `✓${count > 1 ? count : ""}` : "+"}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
