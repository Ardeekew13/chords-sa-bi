"use client";
import { renderLines } from "@/lib/chords";
import type { Song } from "@/lib/db";

export function SongSheet({
  song,
  steps,
  flats,
  fontSize,
  compactRepeats,
  chordsOnly = false,
}: {
  song: Song;
  steps: number;
  flats: boolean;
  fontSize: number;
  compactRepeats: boolean;
  chordsOnly?: boolean;
}) {
  const byId = new Map(song.sections.map((s) => [s.id, s]));
  const seen = new Set<string>();
  const order = song.arrangement.length ? song.arrangement : song.sections.map((s) => s.id);

  return (
    <div className="font-mono" style={{ fontSize }}>
      {order.map((id, idx) => {
        const sec = byId.get(id);
        if (!sec) return null;
        const repeat = seen.has(id);
        seen.add(id);
        // Count consecutive repeats: Chorus, Chorus -> "Chorus ×2"
        if (idx > 0 && order[idx - 1] === id && compactRepeats) return null;
        let times = 1;
        while (compactRepeats && order[idx + times] === id) times++;

        return (
          <section key={idx} className="mb-5 break-inside-avoid">
            <h3 className="mb-1 font-sans text-[0.8em] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              {sec.name}
              {times > 1 && <span className="ml-2 rounded bg-amber-500/15 px-1.5 py-0.5">×{times}</span>}
              {repeat && compactRepeats && <span className="ml-2 font-normal normal-case text-zinc-400">(repeat)</span>}
            </h3>
            {!(repeat && compactRepeats) && (
              <div className="overflow-x-auto">
                {renderLines(sec.content, steps, flats)
                  .filter((l) => !chordsOnly || l.type === "chords" || l.type === "comment")
                  .map((l, i) =>
                  l.type === "blank" ? (
                    <div key={i} className="h-[0.8em]" />
                  ) : l.type === "comment" ? (
                    <div key={i} className="font-sans italic text-zinc-500">{l.text}</div>
                  ) : (
                    <pre
                      key={i}
                      className={
                        l.type === "chords"
                          ? "whitespace-pre font-bold leading-tight text-sky-600 dark:text-sky-400"
                          : "whitespace-pre leading-snug"
                      }
                    >
                      {l.text}
                    </pre>
                  ),
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
