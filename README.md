# Chordbook — offline chord sheets

Next.js (App Router, static export) PWA. Everything is stored on the device in IndexedDB (Dexie), and a service worker precaches the whole app, so after the first visit it works with no internet.

## Features
- **📋 Paste**: copy a song from any chord site, tap Paste — it is created instantly (title, artist, key, capo, sections detected; site junk stripped; added to the selected category)
- **Songs**: paste chord sheets (chords-above-lyrics or ChordPro `[G]inline`); section headers (`[Verse 1]`, `Chorus:`, `Intro: G D Em C`) are auto-detected
- **Transpose**: −/+ per song (remembered), ♯/♭ toggle, and “Rewrite chords” in the editor to change the key permanently
- **Sequence editor**: reorder Intro / Verses / Chorus / Ending, repeat sections, drag or use arrows
- **Categories**: tag songs (Worship, Wedding, Acoustic…) and filter the library
- **Setlists**: ordered lists with per-setlist key, ▶ Play mode with Prev/Next
- Autoscroll, font size, collapse repeats, chords-only view
- Backup/restore JSON, import .txt/.cho files

## Run
```bash
npm install
npm run dev        # development (service worker disabled on localhost)
npm run build      # static site in ./out + generates out/sw.js
npm run preview    # serve ./out
```

## Deploy (free, once)
- **Vercel / Netlify / Cloudflare Pages**: build command `npm run build`, output directory `out`.
- **GitHub Pages under /repo-name**: add `basePath: "/repo-name"` to `next.config.ts`.

Then open the site on your phone → *Add to Home Screen*. It runs offline from then on. New deploys update automatically next time you open it online.

## Structure
- `src/lib/chords.ts` — chord detection, transpose, parsing pasted songs
- `src/lib/db.ts` — Dexie schema (songs, setlists), backup
- `src/components/` — Library, SongView, SongEditor, Setlists, Settings
- `scripts/generate-sw.mjs` — post-build service worker generator

## Claude artifact version
`npm run build:artifact` bundles the same app into one file (`dist-artifact/index.html`) for a Claude artifact.
There, songs are stored in the artifact's database (private to each signed-in user, synced across devices)
instead of IndexedDB, and navigation and dialogs run inside the page. It needs a connection to claude.ai and does not run offline.
