// Chord parsing, detection, transposition and song-text parsing.

const SHARPS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLATS = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const NOTE_INDEX: Record<string, number> = {
  C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4, "E#": 5, F: 5,
  "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11,
};

// root + quality + optional slash bass
export const CHORD_RE =
  /^([A-G](?:#|b)?)((?:maj|min|dim|aug|sus|add|m|M|\+|-|°|ø|Δ|\d|\(|\)|#|b|\/(?![A-G]))*)(?:\/([A-G](?:#|b)?))?$/;

export function isChord(token: string): boolean {
  return CHORD_RE.test(token);
}

// Tokens that may appear on a chord line without being chords.
const NEUTRAL_TOKEN = /^(\||\|\||:\||\|:|-+|\/|x\d+|\d+x|\(x?\d+x?\)|N\.?C\.?|\.\.\.|%|\(|\)|\*+|>|<|\.+)$/i;

export function isChordLine(line: string): boolean {
  const tokens = line.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return false;
  let chords = 0;
  let other = 0;
  for (const raw of tokens) {
    const t = raw.replace(/^\(+|\)+$/g, "");
    if (!t || NEUTRAL_TOKEN.test(raw)) continue;
    if (isChord(t)) chords++;
    else other++;
  }
  return chords > 0 && chords >= other * 3; // allow small amount of noise
}

export function noteIndex(note: string): number {
  return NOTE_INDEX[note] ?? -1;
}

function shiftNote(note: string, steps: number, flats: boolean): string {
  const i = noteIndex(note);
  if (i < 0) return note;
  const n = (((i + steps) % 12) + 12) % 12;
  return (flats ? FLATS : SHARPS)[n];
}

export function transposeChord(chord: string, steps: number, flats = false): string {
  if (!steps && !flats) return chord;
  const m = chord.match(CHORD_RE);
  if (!m) return chord;
  const [, root, quality, bass] = m;
  return shiftNote(root, steps, flats) + quality + (bass ? "/" + shiftNote(bass, steps, flats) : "");
}

/** Transpose every chord token in a chord line, keeping column alignment. */
export function transposeChordLine(line: string, steps: number, flats = false): string {
  if (!steps && !flats) return line;
  let out = "";
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    const pos = m.index;
    const tok = m[0];
    const lead = tok.match(/^\(*/)![0];
    const trail = tok.match(/\)*$/)![0];
    const core = tok.slice(lead.length, tok.length - trail.length);
    const next = isChord(core) ? lead + transposeChord(core, steps, flats) + trail : tok;
    if (out.length < pos) out += " ".repeat(pos - out.length);
    else if (out.length && !out.endsWith(" ")) out += " ";
    out += next;
  }
  return out;
}

const INLINE_RE = /\[([^\]]+)\]/g;

export function hasInlineChords(line: string): boolean {
  INLINE_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = INLINE_RE.exec(line))) if (isChord(m[1].trim())) return true;
  return false;
}

/** "[G]Amazing [C]grace" -> { chords: "G       C", lyrics: "Amazing grace" } */
export function inlineToTwoLines(line: string): { chords: string; lyrics: string } {
  let chords = "";
  let lyrics = "";
  let last = 0;
  INLINE_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = INLINE_RE.exec(line))) {
    const c = m[1].trim();
    if (!isChord(c)) continue;
    lyrics += line.slice(last, m.index);
    last = m.index + m[0].length;
    if (chords.length > lyrics.length) lyrics += " ".repeat(chords.length - lyrics.length);
    else if (chords.length < lyrics.length) chords += " ".repeat(lyrics.length - chords.length);
    if (chords.length && !chords.endsWith(" ")) {
      chords += " ";
      lyrics += " ";
    }
    chords += c;
  }
  lyrics += line.slice(last);
  return { chords: chords.trimEnd(), lyrics };
}

export type RenderLine =
  | { type: "chords"; text: string }
  | { type: "lyrics"; text: string }
  | { type: "comment"; text: string }
  | { type: "blank" };

/** Convert a section's raw content into display lines, transposed. */
export function renderLines(content: string, steps: number, flats: boolean): RenderLine[] {
  const out: RenderLine[] = [];
  for (const raw of content.replace(/\r/g, "").split("\n")) {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim()) {
      out.push({ type: "blank" });
    } else if (/^\s*\{(c|comment|ci):\s*(.*)\}\s*$/i.test(line)) {
      out.push({ type: "comment", text: line.replace(/^\s*\{\w+:\s*|\}\s*$/g, "") });
    } else if (/^\s*#/.test(line)) {
      out.push({ type: "comment", text: line.replace(/^\s*#\s?/, "") });
    } else if (hasInlineChords(line)) {
      const { chords, lyrics } = inlineToTwoLines(line);
      out.push({ type: "chords", text: transposeChordLine(chords, steps, flats) });
      if (lyrics.trim()) out.push({ type: "lyrics", text: lyrics });
    } else if (isChordLine(line)) {
      out.push({ type: "chords", text: transposeChordLine(line, steps, flats) });
    } else {
      out.push({ type: "lyrics", text: line });
    }
  }
  while (out.length && out[out.length - 1].type === "blank") out.pop();
  while (out.length && out[0].type === "blank") out.shift();
  return out;
}

export function transposeKey(key: string, steps: number, flats: boolean): string {
  if (!key) return "";
  return transposeChord(key.trim(), steps, flats);
}

export const KEYS = SHARPS;

// ---------- Parsing pasted songs into sections ----------

const SECTION_WORDS =
  "intro|verse|chorus|pre[- ]?chorus|bridge|outro|ending|end|interlude|instrumental|tag|refrain|coda|solo|hook|break|turnaround|vamp|post[- ]?chorus|riff";
const HEADER_RE = new RegExp(
  `^\\s*[\\[(]?\\s*((?:${SECTION_WORDS})(?:\\s*\\d+)?(?:\\s*[^\\]):]{0,20})?)\\s*[\\])]?\\s*:?\\s*$`,
  "i",
);
const HEADER_WITH_CHORDS_RE = new RegExp(
  `^\\s*[\\[(]?\\s*((?:${SECTION_WORDS})(?:\\s*\\d+)?)\\s*[\\])]?\\s*:\\s*(.+)$`,
  "i",
);
const CHORDPRO_START = /^\s*\{\s*(?:start_of_|so)(chorus|verse|bridge|tab|c|v|b)\s*(?::\s*(.*?))?\s*\}\s*$/i;
const CHORDPRO_END = /^\s*\{\s*(?:end_of_|eo)\w+\s*\}\s*$/i;
const CHORDPRO_META = /^\s*\{\s*(title|t|artist|subtitle|st|key|capo|tempo)\s*:\s*(.*?)\s*\}\s*$/i;

function titleCase(s: string) {
  return s
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/Pre Chorus|Prechorus/i, "Pre-Chorus");
}

export interface ParsedSong {
  title?: string;
  artist?: string;
  key?: string;
  capo?: number;
  bpm?: number;
  sections: { id: string; name: string; content: string }[];
  arrangement: string[];
}

/** Clean text copied from chord websites (UG markup, nbsp, tabs). */
export function cleanPastedText(text: string): string {
  return text
    .replace(/\r/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/\t/g, "    ")
    .replace(/\[\/?(ch|tab)\]/gi, "")
    .replace(/\n{3,}/g, "\n\n");
}

/** "Song Name Chords by Artist" -> { title, artist } */
function titleLine(line: string): { title: string; artist: string } | null {
  const m = line.trim().match(/^(.+?)\s+(?:chords|tabs?|ukulele chords|ukulele|guitar chords)\s+by\s+(.+)$/i);
  return m ? { title: m[1].trim(), artist: m[2].trim() } : null;
}

export function parseSongText(rawText: string, makeId: () => string): ParsedSong {
  const result: ParsedSong = { sections: [], arrangement: [] };
  const text = cleanPastedText(rawText);
  const byName = new Map<string, string>();
  let current: { id: string; name: string; lines: string[] } | null = null;
  const draft: { id: string; name: string; lines: string[] }[] = [];

  const open = (name: string) => {
    current = { id: makeId(), name, lines: [] };
    draft.push(current);
  };

  const allLines = text.split("\n");
  const isHeader = (l: string) => {
    const b = l.match(/^\s*\[([^\]]+)\]\s*$/);
    if (b) return !isChord(b[1].trim()) && new RegExp(`^(${SECTION_WORDS})`, "i").test(b[1].trim());
    return (HEADER_RE.test(l) && !isChordLine(l)) || CHORDPRO_START.test(l) || (HEADER_WITH_CHORDS_RE.test(l) && isChordLine(l.replace(/^[^:]*:/, "")));
  };
  // Text copied from a web page has site junk before the song; if the song has
  // section headers, ignore everything before the first one (except metadata).
  const firstHeader = allLines.findIndex(isHeader);
  const JUNK = /^\s*(difficulty|tuning|author|last (update|edit)|rating|print|transpose|autoscroll|report|chords?$|strumming|font|x$)/i;

  for (const [li, raw] of allLines.entries()) {
    const line = raw.replace(/\s+$/, "");
    let m: RegExpMatchArray | null;
    if (!current && JUNK.test(line)) continue;
    if (/^\s*(last (update|edit)|rating|report bad|difficulty|tuning|author)\b/i.test(line)) continue;
    if (firstHeader > 0 && li < firstHeader) {
      const tl = !result.title && titleLine(line);
      if (tl) {
        result.title = tl.title;
        result.artist = result.artist || tl.artist;
      } else if ((m = line.match(/^\s*capo\s*:?\s*(\d+)/i))) result.capo = parseInt(m[1]) || 0;
      else if ((m = line.match(/^\s*key\s*:\s*([A-G][#b]?m?)\s*$/i))) result.key = m[1];
      else if ((m = line.match(CHORDPRO_META)) && /^t(itle)?$/i.test(m[1])) result.title = m[2];
      else if ((m = line.match(/^\s*title\s*:\s*(.+)$/i))) result.title = m[1].trim();
      else if ((m = line.match(/^\s*artist\s*:\s*(.+)$/i))) result.artist = m[1].trim();
      continue;
    }

    if ((m = line.match(CHORDPRO_META))) {
      const k = m[1].toLowerCase();
      if (k === "title" || k === "t") result.title = m[2];
      else if (k === "artist" || k === "subtitle" || k === "st") result.artist = m[2];
      else if (k === "key") result.key = m[2];
      else if (k === "capo") result.capo = parseInt(m[2]) || 0;
      else if (k === "tempo") result.bpm = parseInt(m[2]) || undefined;
      continue;
    }
    if (!current && !result.title) {
      const tl = titleLine(line);
      if (tl) {
        result.title = tl.title;
        result.artist = result.artist || tl.artist;
        continue;
      }
    }
    if (!current && (m = line.match(/^\s*capo\s*:?\s*(\d+)/i))) {
      result.capo = parseInt(m[1]) || 0;
      continue;
    }
    if (!current && (m = line.match(/^\s*(title|artist|key|capo|tempo|bpm)\s*:\s*(.+)$/i))) {
      const k = m[1].toLowerCase();
      if (k === "title") result.title = m[2].trim();
      else if (k === "artist") result.artist = m[2].trim();
      else if (k === "key") result.key = m[2].trim();
      else if (k === "capo") result.capo = parseInt(m[2]) || 0;
      else result.bpm = parseInt(m[2]) || undefined;
      continue;
    }
    if ((m = line.match(CHORDPRO_START))) {
      const map: Record<string, string> = { c: "Chorus", v: "Verse", b: "Bridge" };
      const t = m[1].toLowerCase();
      open(m[2] || map[t] || titleCase(t));
      continue;
    }
    if (CHORDPRO_END.test(line)) {
      current = null;
      continue;
    }
    // A bracket containing a chord (e.g. "[G]") is NOT a header.
    const bracket = line.match(/^\s*\[([^\]]+)\]\s*$/);
    if ((bracket && !isChord(bracket[1].trim())) || (!bracket && (m = line.match(HEADER_RE)) && !isChordLine(line))) {
      const name = titleCase((bracket ? bracket[1] : m![1]).replace(/:$/, ""));
      open(name);
      continue;
    }
    if ((m = line.match(HEADER_WITH_CHORDS_RE)) && isChordLine(m[2])) {
      open(titleCase(m[1]));
      current!.lines.push(m[2]);
      continue;
    }
    if (!current) {
      if (!line.trim()) continue;
      open(draft.length ? "Section" : firstHeader === -1 ? "Song" : "Intro");
    }
    current!.lines.push(line);
  }

  // Number duplicate "Verse" names, reuse repeated empty headers as references.
  const counts: Record<string, number> = {};
  for (const d of draft) {
    const content = d.lines.join("\n").replace(/^\n+|\n+$/g, "");
    const key = d.name.toLowerCase();
    if (!content.trim()) {
      const existing = byName.get(key);
      if (existing) {
        result.arrangement.push(existing);
        continue;
      }
    }
    let name = d.name;
    const base = d.name.replace(/\s*\d+$/, "").toLowerCase();
    const used = result.sections.filter((s) => s.name.replace(/\s*\d+$/, "").toLowerCase() === base).length;
    if (used && !/\d$/.test(d.name)) {
      // Second plain "Verse" after "Verse 1" -> "Verse 2"
      counts[base] = Math.max(counts[base] || 0, used) + 1;
      name = `${d.name} ${counts[base]}`;
    }
    byName.set(name.toLowerCase(), d.id);
    if (!byName.has(key)) byName.set(key, d.id);
    result.sections.push({ id: d.id, name, content });
    result.arrangement.push(d.id);
  }
  return result;
}

/** Detect a probable key from the first chord found. */
export function guessKey(sections: { content: string }[]): string {
  for (const s of sections)
    for (const l of renderLines(s.content, 0, false))
      if (l.type === "chords") {
        const first = l.text.trim().split(/\s+/).find((t) => isChord(t.replace(/[()]/g, "")));
        if (first) {
          const m = first.replace(/[()]/g, "").match(CHORD_RE)!;
          return m[1] + (/^m(?!aj)/.test(m[2]) ? "m" : "");
        }
      }
  return "";
}

/** Permanently transpose raw section text (chord lines and inline [C] chords). */
export function transposeContent(content: string, steps: number, flats: boolean): string {
  return content
    .split("\n")
    .map((line) => {
      if (hasInlineChords(line))
        return line.replace(/\[([^\]]+)\]/g, (all, c: string) => (isChord(c.trim()) ? `[${transposeChord(c.trim(), steps, flats)}]` : all));
      const m = line.match(HEADER_WITH_CHORDS_RE);
      if (m && isChordLine(m[2])) {
        const idx = line.length - m[2].length;
        return line.slice(0, idx) + transposeChordLine(m[2], steps, flats);
      }
      if (isChordLine(line)) return transposeChordLine(line, steps, flats);
      return line;
    })
    .join("\n");
}
