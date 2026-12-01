"use client";
import { useEffect, useRef, useState } from "react";
import { newSong, uid } from "@/lib/db";
import { exportBackup, importBackup, putSong, useSyncStatus } from "@/lib/store";
import { IS_ARTIFACT, getCapability } from "@/lib/target";
import { askConfirm } from "./ui";
import { parseSongText, guessKey } from "@/lib/chords";
import { Btn } from "./ui";

export function Settings() {
  const fileRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState("");
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [usage, setUsage] = useState("");

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted);
    navigator.storage?.estimate?.().then((e) => e.usage != null && setUsage(`${(e.usage / 1024 / 1024).toFixed(1)} MB used`));
  }, []);

  const sync = useSyncStatus();
  const download = async () => {
    const data = exportBackup();
    const json = JSON.stringify(data, null, 2);
    const filename = `chordbook-backup-${new Date().toISOString().slice(0, 10)}.json`;
    if (IS_ARTIFACT) {
      const dl = await getCapability<{ save(o: { filename: string; data: string }): Promise<unknown> }>("downloads", 3000);
      try {
        if (!dl) throw new Error();
        await dl.save({ filename, data: json });
        setMsg(`Exported ${data.songs.length} songs and ${data.setlists.length} setlists.`);
      } catch {
        try {
          await navigator.clipboard.writeText(json);
          setMsg("Download wasn't allowed, so the backup was copied to your clipboard instead. Paste it into a Notes file to keep it.");
        } catch {
          setMsg("Couldn't save the backup here.");
        }
      }
      return;
    }
    const blob = new Blob([json], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
    setMsg(`Exported ${data.songs.length} songs and ${data.setlists.length} setlists.`);
  };

  const onImport = async (f: File | undefined) => {
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      const replace = await askConfirm("Replace ALL current songs and setlists with this backup, or merge it with what you have?", { okLabel: "Replace all", cancelLabel: "Merge", danger: true });
      const r = await importBackup(data, replace ? "replace" : "merge");
      setMsg(`Imported ${r.songs} songs and ${r.setlists} setlists.`);
    } catch (e) {
      setMsg("Import failed: " + (e as Error).message);
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  const onImportText = async (files: FileList | null) => {
    if (!files?.length) return;
    let n = 0;
    for (const f of Array.from(files)) {
      const p = parseSongText(await f.text(), uid);
      if (!p.sections.length) continue;
      await putSong(
        newSong({
          title: p.title || f.name.replace(/\.\w+$/, ""),
          artist: p.artist || "",
          key: p.key || guessKey(p.sections),
          capo: p.capo || 0,
          bpm: p.bpm,
          sections: p.sections,
          arrangement: p.arrangement,
        }),
      );
      n++;
    }
    setMsg(`Imported ${n} song file(s).`);
    if (textRef.current) textRef.current.value = "";
  };

  return (
    <div className="space-y-6 text-sm">
      <section className="space-y-2">
        <h2 className="font-semibold">Backup</h2>
        <p className="text-zinc-500">Your songs live only on this device. Export a backup regularly, and use it to move songs to another phone or computer.</p>
        <div className="flex flex-wrap gap-2">
          <Btn variant="primary" onClick={download}>⬇ Export backup (.json)</Btn>
          <Btn onClick={() => fileRef.current?.click()}>⬆ Restore backup</Btn>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => onImport(e.target.files?.[0])} />
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Import song files</h2>
        <p className="text-zinc-500">Import one or many .txt / .cho / .chordpro files. Each file becomes a song.</p>
        <Btn onClick={() => textRef.current?.click()}>📄 Choose files</Btn>
        <input ref={textRef} type="file" multiple accept=".txt,.cho,.chopro,.chordpro,.crd,text/plain" hidden onChange={(e) => onImportText(e.target.files)} />
      </section>

      {IS_ARTIFACT && (
        <section className="space-y-1">
          <h2 className="font-semibold">Sync</h2>
          <p className="text-zinc-500">
            {sync.mode === "cloud" ? "✓ Your songs are saved to your Claude account and sync to every device where you open this page." : sync.note || "Connecting…"}
          </p>
        </section>
      )}

      {!IS_ARTIFACT && <section className="space-y-2">
        <h2 className="font-semibold">Offline storage</h2>
        <p className="text-zinc-500">
          {persisted ? "✓ Storage is persistent — the browser won't auto-clear your songs." : "Ask the browser to keep your songs permanently (recommended)."} {usage && `· ${usage}`}
        </p>
        {!persisted && (
          <Btn onClick={async () => setPersisted((await navigator.storage?.persist?.()) ?? false)}>Make storage persistent</Btn>
        )}
      </section>}

      {!IS_ARTIFACT && <section className="space-y-1 text-zinc-500">
        <h2 className="font-semibold text-zinc-900 dark:text-zinc-100">Install as app</h2>
        <p><b>Android (Chrome):</b> menu ⋮ → Install app / Add to Home screen.</p>
        <p><b>iPhone (Safari):</b> Share → Add to Home Screen.</p>
        <p>After opening it once online, it works fully offline.</p>
      </section>}

      {msg && <div className="rounded-lg bg-amber-500/15 p-3">{msg}</div>}
    </div>
  );
}
