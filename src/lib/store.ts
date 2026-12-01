"use client";
// One in-memory store, backed either by IndexedDB (PWA / fallback) or by the
// Claude artifact database (synced across the user's devices).
import { useSyncExternalStore } from "react";
import { db as dexie, type Setlist, type Song } from "./db";
import { IS_ARTIFACT, getCapability } from "./target";

type Unsub = () => void;
interface DocRef {
  set(d: Record<string, unknown>): Promise<void>;
  delete(): Promise<void>;
}
interface Snap {
  docs: { id: string; data(): Record<string, unknown> | undefined }[];
  metadata: { fromCache: boolean };
}
interface CollRef {
  doc(id: string): DocRef;
  onSnapshot(next: (s: Snap) => void, err?: (e: { code: string }) => void): Unsub;
}
interface ClaudeDB {
  doc(path: string): { collection(p: string): CollRef };
}

export type SyncMode = "loading" | "cloud" | "local";

const state = {
  songs: new Map<string, Song>(),
  setlists: new Map<string, Setlist>(),
  ready: false,
  mode: "loading" as SyncMode,
  note: "",
};
let version = 0;
const listeners = new Set<() => void>();
const emit = () => {
  version++;
  listeners.forEach((l) => l());
};

let cloud: { songs: CollRef; setlists: CollRef } | null = null;
let started = false;

async function startLocal(note = "") {
  const [songs, setlists] = await Promise.all([dexie.songs.toArray(), dexie.setlists.toArray()]);
  state.songs = new Map(songs.map((s) => [s.id, s]));
  state.setlists = new Map(setlists.map((s) => [s.id, s]));
  state.mode = "local";
  state.note = note;
  state.ready = true;
  emit();
}

async function startCloud(): Promise<boolean> {
  const cdb = await getCapability<ClaudeDB>("db");
  const user = await getCapability<{ id(): Promise<string | null> }>("user");
  const uid = user ? await user.id().catch(() => null) : null;
  if (!cdb || !uid) return false;
  const lib = cdb.doc(`data/users/${uid}/lib`);
  cloud = { songs: lib.collection("songs"), setlists: lib.collection("setlists") };
  let gotSongs = false;
  let gotSets = false;
  const timer = setTimeout(() => {
    if (!state.ready) {
      state.note = "Can't reach your saved songs yet — check your connection.";
      emit();
    }
  }, 10000);
  const done = () => {
    if (gotSongs && gotSets && !state.ready) {
      clearTimeout(timer);
      state.ready = true;
      state.note = "";
      emit();
    }
  };
  const onErr = () => {
    state.note = "Sync stopped. Reopen the page to reconnect.";
    emit();
  };
  cloud.songs.onSnapshot((snap) => {
    state.songs = new Map(snap.docs.map((d) => [d.id, d.data() as unknown as Song]));
    if (!snap.metadata.fromCache) gotSongs = true;
    done();
    emit();
  }, onErr);
  cloud.setlists.onSnapshot((snap) => {
    state.setlists = new Map(snap.docs.map((d) => [d.id, d.data() as unknown as Setlist]));
    if (!snap.metadata.fromCache) gotSets = true;
    done();
    emit();
  }, onErr);
  state.mode = "cloud";
  emit();
  return true;
}

export function startStore() {
  if (started) return;
  started = true;
  if (IS_ARTIFACT) {
    startCloud().then((ok) => {
      if (!ok) startLocal("Not signed in — songs are saved only in this browser.").catch(() => {});
    });
  } else {
    startLocal().catch(() => {
      state.ready = true;
      state.mode = "local";
      state.note = "Storage unavailable in this browser.";
      emit();
    });
  }
}

// ---------- writes (one write at a time per document) ----------
const queues = new Map<string, Promise<unknown>>();
function queued(key: string, fn: () => Promise<unknown>) {
  const next = (queues.get(key) ?? Promise.resolve()).catch(() => {}).then(fn);
  queues.set(key, next);
  return next.catch((e) => {
    state.note = e?.code === "quota_exceeded" ? "Storage is full — delete some songs." : "Couldn't save a change. Try again.";
    emit();
  });
}
const plain = <T,>(x: T) => JSON.parse(JSON.stringify(x)) as Record<string, unknown>;

export function putSong(song: Song) {
  state.songs.set(song.id, song);
  emit();
  return queued("s" + song.id, () => (cloud ? cloud.songs.doc(song.id).set(plain(song)) : dexie.songs.put(song)));
}
export function updateSong(id: string, patch: Partial<Song>) {
  const cur = state.songs.get(id);
  if (!cur) return Promise.resolve();
  return putSong({ ...cur, ...patch, updatedAt: Date.now() });
}
export function deleteSong(id: string) {
  state.songs.delete(id);
  emit();
  const p = queued("s" + id, () => (cloud ? cloud.songs.doc(id).delete() : dexie.songs.delete(id)));
  for (const sl of state.setlists.values())
    if (sl.items.some((i) => i.songId === id)) updateSetlist(sl.id, { items: sl.items.filter((i) => i.songId !== id) });
  return p;
}
export function putSetlist(sl: Setlist) {
  state.setlists.set(sl.id, sl);
  emit();
  return queued("l" + sl.id, () => (cloud ? cloud.setlists.doc(sl.id).set(plain(sl)) : dexie.setlists.put(sl)));
}
export function updateSetlist(id: string, patch: Partial<Setlist>) {
  const cur = state.setlists.get(id);
  if (!cur) return Promise.resolve();
  return putSetlist({ ...cur, ...patch, updatedAt: Date.now() });
}
export function deleteSetlist(id: string) {
  state.setlists.delete(id);
  emit();
  return queued("l" + id, () => (cloud ? cloud.setlists.doc(id).delete() : dexie.setlists.delete(id)));
}

// ---------- reads ----------
export const getSongs = () => [...state.songs.values()].sort((a, b) => (a.title || "").localeCompare(b.title || ""));
export const getSetlists = () => [...state.setlists.values()].sort((a, b) => b.updatedAt - a.updatedAt);
export const getSong = (id: string) => state.songs.get(id);
export const getSetlist = (id: string) => state.setlists.get(id);
export const isReady = () => state.ready;

function useVersion() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
    () => 0,
  );
}
/** undefined while loading (like useLiveQuery), then the value. */
export function useStore<T>(select: () => T): T | undefined {
  useVersion();
  return state.ready ? select() : undefined;
}
export function useSyncStatus() {
  useVersion();
  return { mode: state.mode, note: state.note, ready: state.ready };
}

// ---------- backup ----------
export function exportBackup() {
  return { app: "chordbook", version: 1, exportedAt: new Date().toISOString(), songs: getSongs(), setlists: getSetlists() };
}
export async function importBackup(data: unknown, mode: "merge" | "replace") {
  const d = data as { songs?: Song[]; setlists?: Setlist[] };
  if (!d || !Array.isArray(d.songs)) throw new Error("Not a Chordbook backup file");
  if (mode === "replace") {
    await Promise.all([...state.songs.keys()].filter((k) => !d.songs!.some((s) => s.id === k)).map((k) => deleteSong(k)));
    await Promise.all([...state.setlists.keys()].map((k) => deleteSetlist(k)));
  }
  await Promise.all(d.songs.map((s) => putSong(s)));
  if (Array.isArray(d.setlists)) await Promise.all(d.setlists.map((s) => putSetlist(s)));
  return { songs: d.songs.length, setlists: d.setlists?.length ?? 0 };
}
