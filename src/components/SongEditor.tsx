"use client";
import { useEffect, useMemo, useState } from "react";
import { guessKey, parseSongText, transposeContent, transposeKey } from "@/lib/chords";
import { newSong, uid, type Section, type Song } from "@/lib/db";
import { deleteSong, getSong, getSongs, putSong, useStore } from "@/lib/store";
import { IS_ARTIFACT } from "@/lib/target";
import { back, go } from "@/lib/router";
import { SongSheet } from "./SongSheet";
import { Btn, Field, Icon, TopBar, askConfirm, inputCls, notify } from "./ui";

const QUICK = ["Intro", "Verse", "Pre-Chorus", "Chorus", "Bridge", "Instrumental", "Ending"];

export function SongEditor({ id }: { id?: string }) {
  const existing = useStore(() => (id ? getSong(id) : undefined));
  const songsAll = useStore(getSongs);
  const allCats = useMemo(() => {
    const s = new Set<string>();
    songsAll?.forEach((x) => x.categories.forEach((c) => s.add(c)));
    return [...s].sort();
  }, [songsAll]);

  const [draft, setDraft] = useState<Song | null>(null);
  const [dirty, setDirty] = useState(false);
  const [paste, setPaste] = useState<string | null>(null);
  const [catInput, setCatInput] = useState("");
  const [tab, setTab] = useState<"edit" | "preview">("edit");
  const [dragFrom, setDragFrom] = useState<number | null>(null);

  useEffect(() => {
    if (draft) return;
    if (!id) {
      setDraft(newSong());
      setPaste("");
    } else if (existing) setDraft(structuredClone(existing));
  }, [id, existing, draft]);

  const nameCounts = useMemo(() => {
    const m: Record<string, number> = {};
    draft?.arrangement.forEach((a) => (m[a] = (m[a] || 0) + 1));
    return m;
  }, [draft]);

  if (!draft) return null;

  const update = (p: Partial<Song>) => {
    setDraft({ ...draft, ...p });
    setDirty(true);
  };
  const updateSection = (sid: string, p: Partial<Section>) =>
    update({ sections: draft.sections.map((s) => (s.id === sid ? { ...s, ...p } : s)) });

  const addSection = (base: string) => {
    const same = draft.sections.filter((s) => s.name.replace(/\s*\d+$/, "") === base).length;
    const name = base === "Verse" ? `Verse ${same + 1}` : same ? `${base} ${same + 1}` : base;
    const s: Section = { id: uid(), name, content: "" };
    update({ sections: [...draft.sections, s], arrangement: [...draft.arrangement, s.id] });
    setTimeout(() => document.getElementById(`sec-${s.id}`)?.focus(), 50);
  };
  const removeSection = async (sid: string) => {
    const sec = draft.sections.find((s) => s.id === sid);
    if (sec?.content.trim() && !(await askConfirm(`Delete section “${sec.name}”?`, { okLabel: "Delete", danger: true }))) return;
    update({ sections: draft.sections.filter((s) => s.id !== sid), arrangement: draft.arrangement.filter((a) => a !== sid) });
  };
  const duplicateSection = (sid: string) => {
    const sec = draft.sections.find((s) => s.id === sid)!;
    const copy = { ...sec, id: uid(), name: sec.name + " (copy)" };
    const i = draft.sections.findIndex((s) => s.id === sid);
    const sections = [...draft.sections];
    sections.splice(i + 1, 0, copy);
    update({ sections });
  };

  const moveSeq = (from: number, to: number) => {
    if (to < 0 || to >= draft.arrangement.length || from === to) return;
    const a = [...draft.arrangement];
    const [x] = a.splice(from, 1);
    a.splice(to, 0, x);
    update({ arrangement: a });
  };

  const applyPaste = async () => {
    if (paste == null) return;
    if (draft.sections.length && !(await askConfirm("Replace current sections with the pasted song?", { okLabel: "Replace" }))) return;
    const p = parseSongText(paste, uid);
    update({
      title: draft.title || p.title || "",
      artist: draft.artist || p.artist || "",
      key: draft.key || p.key || guessKey(p.sections),
      capo: draft.capo || p.capo || 0,
      bpm: draft.bpm || p.bpm,
      sections: p.sections,
      arrangement: p.arrangement,
    });
    setPaste(null);
  };

  const transposeText = (n: number) => {
    update({
      key: draft.key ? transposeKey(draft.key, n, draft.preferFlats) : draft.key,
      sections: draft.sections.map((s) => ({ ...s, content: transposeContent(s.content, n, draft.preferFlats) })),
    });
  };

  const save = async () => {
    const song = { ...draft, title: draft.title.trim() || "Untitled", updatedAt: Date.now() };
    await putSong(song);
    setDirty(false);
    if (!id) go(`song/${song.id}`, { replace: true });
    else back(`song/${song.id}`);
  };

  const cancel = async () => {
    if (dirty && !(await askConfirm("Discard your changes?", { okLabel: "Discard", danger: true }))) return;
    back(id ? `song/${id}` : "");
  };

  const del = async () => {
    if (!id || !(await askConfirm(`Delete “${draft.title}” permanently?`, { okLabel: "Delete", danger: true }))) return;
    await deleteSong(id);
    go("", { replace: true });
  };

  const addCategory = (c: string) => {
    const v = c.trim();
    if (v && !draft.categories.includes(v)) update({ categories: [...draft.categories, v] });
    setCatInput("");
  };

  const secName = (sid: string) => draft.sections.find((s) => s.id === sid)?.name ?? "?";

  return (
    <div>
      <TopBar
        left={<Btn variant="ghost" onClick={cancel}>Cancel</Btn>}
        title={id ? "Edit song" : "New song"}
        right={<Btn variant="primary" onClick={save}>Save</Btn>}
      />
      <main className="mx-auto max-w-3xl space-y-6 px-3 py-4">
        <div className="flex gap-1 rounded-lg bg-zinc-200/70 p-1 text-sm dark:bg-zinc-800">
          {(["edit", "preview"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`flex-1 rounded-md py-1.5 capitalize ${tab === t ? "bg-white shadow dark:bg-zinc-950" : ""}`}>
              {t}
            </button>
          ))}
        </div>

        {tab === "preview" ? (
          <SongSheet song={draft} steps={0} flats={false} fontSize={15} compactRepeats={false} />
        ) : (
          <>
            {/* Details */}
            <section className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <Field label="Title">
                  <input className={inputCls} value={draft.title} onChange={(e) => update({ title: e.target.value })} />
                </Field>
              </div>
              <div className="col-span-2">
                <Field label="Artist">
                  <input className={inputCls} value={draft.artist} onChange={(e) => update({ artist: e.target.value })} />
                </Field>
              </div>
              <div className="col-span-2">
                <Field label="Link (optional)">
                  <input type="url" className={inputCls} placeholder="https://tabs.ultimate-guitar.com/…" value={draft.link ?? ""} onChange={(e) => update({ link: e.target.value })} />
                </Field>
              </div>
              <Field label="Key">
                <input className={inputCls} placeholder="e.g. G or Em" value={draft.key} onChange={(e) => update({ key: e.target.value })} />
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Capo">
                  <input type="number" min={0} max={12} className={inputCls} value={draft.capo} onChange={(e) => update({ capo: +e.target.value || 0 })} />
                </Field>
                <Field label="BPM">
                  <input type="number" className={inputCls} value={draft.bpm ?? ""} onChange={(e) => update({ bpm: +e.target.value || undefined })} />
                </Field>
              </div>
              <div className="col-span-2">
                <Field label="Categories">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {draft.categories.map((c) => (
                      <span key={c} className="flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-1 text-xs text-black">
                        {c}
                        <button onClick={() => update({ categories: draft.categories.filter((x) => x !== c) })}>✕</button>
                      </span>
                    ))}
                    {allCats
                      ?.filter((c) => !draft.categories.includes(c))
                      .map((c) => (
                        <button key={c} onClick={() => addCategory(c)} className="rounded-full border border-dashed border-zinc-400 px-2.5 py-1 text-xs text-zinc-500">
                          + {c}
                        </button>
                      ))}
                    <input
                      className={`${inputCls} !w-40 !py-1`}
                      placeholder="New category…"
                      value={catInput}
                      onChange={(e) => setCatInput(e.target.value)}
                      onKeyDown={(e) => (e.key === "Enter" || e.key === ",") && (e.preventDefault(), addCategory(catInput))}
                      onBlur={() => catInput && addCategory(catInput)}
                    />
                  </div>
                </Field>
              </div>
            </section>

            {/* Paste */}
            {paste == null ? (
              <Btn className="w-full" onClick={() => setPaste("")}>📋 Paste / import a full chord sheet</Btn>
            ) : (
              <section className="space-y-2 rounded-xl border border-amber-500/50 bg-amber-500/5 p-3">
                <div className="text-sm font-semibold">Paste chord sheet</div>
                <p className="text-xs text-zinc-500">
                  Chords above lyrics or ChordPro <code>[G]inline</code>. Section headers like <code>[Verse 1]</code>, <code>Chorus:</code>, <code>Intro: G D Em C</code> are detected. An empty
                  repeated header like <code>[Chorus]</code> adds it to the sequence again.
                </p>
                <textarea
                  className={`${inputCls} h-64 font-mono text-xs`}
                  value={paste}
                  onChange={(e) => setPaste(e.target.value)}
                  placeholder={"[Verse 1]\nG           D\nAmazing grace how sweet...\n\n[Chorus]\nC        G\n..."}
                  autoFocus
                />
                <div className="flex gap-2">
                  {!IS_ARTIFACT && <Btn
                    onClick={async () => {
                      try {
                        setPaste(await navigator.clipboard.readText());
                      } catch {
                        notify("Clipboard access was blocked — long-press the box and choose Paste.");
                      }
                    }}
                  >
                    📋 From clipboard
                  </Btn>}
                  <Btn variant="primary" onClick={applyPaste} disabled={!paste.trim()}>Import sections</Btn>
                  <Btn onClick={() => setPaste(null)}>{id || draft.sections.length ? "Close" : "Type manually instead"}</Btn>
                </div>
              </section>
            )}

            {/* Sequence */}
            <section className="space-y-2">
              <div className="flex items-baseline justify-between">
                <h2 className="font-semibold">Sequence</h2>
                <span className="text-xs text-zinc-500">drag or use arrows · sections can repeat</span>
              </div>
              {draft.arrangement.length === 0 && <p className="text-sm text-zinc-500">Empty — add sections below.</p>}
              <ol className="space-y-1">
                {draft.arrangement.map((sid, i) => (
                  <li
                    key={i + sid}
                    draggable
                    onDragStart={() => setDragFrom(i)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragFrom != null) moveSeq(dragFrom, i);
                      setDragFrom(null);
                    }}
                    className={`flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 dark:border-zinc-800 dark:bg-zinc-900 ${dragFrom === i ? "opacity-50" : ""}`}
                  >
                    <span className="cursor-grab select-none px-1 text-zinc-400">⠿</span>
                    <span className="w-5 text-right text-xs text-zinc-400">{i + 1}</span>
                    <span className="flex-1 text-sm font-medium">{secName(sid)}</span>
                    <Btn variant="ghost" className="!px-2 !py-1" disabled={i === 0} onClick={() => moveSeq(i, i - 1)} aria-label="Move up">{Icon.up}</Btn>
                    <Btn variant="ghost" className="!px-2 !py-1" disabled={i === draft.arrangement.length - 1} onClick={() => moveSeq(i, i + 1)} aria-label="Move down">{Icon.down}</Btn>
                    <Btn variant="ghost" className="!px-2 !py-1 text-red-500" onClick={() => update({ arrangement: draft.arrangement.filter((_, j) => j !== i) })} aria-label="Remove from sequence">{Icon.x}</Btn>
                  </li>
                ))}
              </ol>
              {draft.sections.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className="self-center text-xs text-zinc-500">Add to sequence:</span>
                  {draft.sections.map((s) => (
                    <button key={s.id} onClick={() => update({ arrangement: [...draft.arrangement, s.id] })} className="rounded-full border border-zinc-300 px-2.5 py-1 text-xs hover:border-amber-500 dark:border-zinc-700">
                      + {s.name}
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Sections */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold">Sections</h2>
                <div className="flex items-center gap-1 text-xs">
                  <span className="text-zinc-500">Rewrite chords:</span>
                  <Btn className="!px-2 !py-1" onClick={() => transposeText(-1)}>−1</Btn>
                  <Btn className="!px-2 !py-1" onClick={() => transposeText(1)}>+1</Btn>
                  <Btn className="!px-2 !py-1" variant={draft.preferFlats ? "primary" : "soft"} onClick={() => update({ preferFlats: !draft.preferFlats })}>{draft.preferFlats ? "♭" : "♯"}</Btn>
                </div>
              </div>
              {draft.sections.map((s) => (
                <div key={s.id} className="rounded-xl border border-zinc-200 p-2 dark:border-zinc-800">
                  <div className="mb-2 flex items-center gap-2">
                    <input
                      list="section-names"
                      className={`${inputCls} !w-auto flex-1 font-semibold`}
                      value={s.name}
                      onChange={(e) => updateSection(s.id, { name: e.target.value })}
                    />
                    <span className={`whitespace-nowrap text-xs ${nameCounts[s.id] ? "text-zinc-500" : "text-amber-600"}`}>{nameCounts[s.id] ? `used ×${nameCounts[s.id]}` : "unused"}</span>
                    <Btn variant="ghost" className="!px-2 !py-1 text-xs" onClick={() => duplicateSection(s.id)}>Copy</Btn>
                    <Btn variant="ghost" className="!px-2 !py-1 text-red-500" onClick={() => removeSection(s.id)}>{Icon.x}</Btn>
                  </div>
                  <textarea
                    id={`sec-${s.id}`}
                    className={`${inputCls} min-h-28 font-mono text-[13px] leading-snug`}
                    rows={Math.max(4, s.content.split("\n").length + 1)}
                    value={s.content}
                    spellCheck={false}
                    onChange={(e) => updateSection(s.id, { content: e.target.value })}
                    placeholder={"C        G\nLyrics go under the chords"}
                  />
                </div>
              ))}
              <datalist id="section-names">
                {QUICK.concat(["Verse 1", "Verse 2", "Verse 3", "Outro", "Tag", "Interlude", "Solo"]).map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
              <div className="flex flex-wrap gap-1.5">
                {QUICK.map((q) => (
                  <Btn key={q} className="!py-1.5 text-xs" onClick={() => addSection(q)}>
                    + {q}
                  </Btn>
                ))}
              </div>
            </section>

            <Field label="Notes">
              <textarea className={`${inputCls} h-20`} value={draft.notes} onChange={(e) => update({ notes: e.target.value })} placeholder="Strumming pattern, cues, who sings…" />
            </Field>

            {id && (
              <Btn variant="danger" className="w-full" onClick={del}>
                Delete song
              </Btn>
            )}
            <div className="h-16" />
          </>
        )}
      </main>
    </div>
  );
}
