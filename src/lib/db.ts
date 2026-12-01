import Dexie, { type EntityTable } from "dexie";

export interface Section {
  id: string;
  name: string; // "Intro", "Verse 1", "Chorus", "Ending"...
  content: string; // chord sheet text (chords-above-lyrics or [C]inline)
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  key: string; // original key, e.g. "G"
  capo: number;
  bpm?: number;
  categories: string[]; // e.g. ["Worship", "Wedding"]
  sections: Section[];
  arrangement: string[]; // ordered section ids; repeats allowed
  transpose: number; // saved default transpose (semitones)
  preferFlats: boolean;
  notes: string;
  link?: string; // original source URL (e.g. Ultimate Guitar page)
  createdAt: number;
  updatedAt: number;
}

export interface SetlistItem {
  songId: string;
  transpose: number | null; // per-setlist override, null = song default
}

export interface Setlist {
  id: string;
  name: string;
  date?: string;
  items: SetlistItem[];
  createdAt: number;
  updatedAt: number;
}

export const db = new Dexie("chordbook") as Dexie & {
  songs: EntityTable<Song, "id">;
  setlists: EntityTable<Setlist, "id">;
};

db.version(1).stores({
  songs: "id, title, artist, *categories, updatedAt",
  setlists: "id, name, updatedAt",
});

export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function newSong(partial: Partial<Song> = {}): Song {
  const now = Date.now();
  return {
    id: uid(),
    title: "",
    artist: "",
    key: "",
    capo: 0,
    categories: [],
    sections: [],
    arrangement: [],
    transpose: 0,
    preferFlats: false,
    notes: "",
    createdAt: now,
    updatedAt: now,
    ...partial,
  };
}

