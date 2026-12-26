import { useEffect, useState } from 'react';
import type { Book } from './types';

/** What the book is about, and how readers rated it: number of 1, 2, 3, 4 and 5 star ratings */
export interface About { text: string; stars: number[] }

const seen = new Map<string, About>();
/** Preview builds can't reach the web, so there's nothing to ask */
const offline = !!import.meta.env.VITE_BUNDLED_COVERS;
const blank = (b: Book): About => ({ text: b.about ?? '', stars: b.r ?? [] });

export const count = (a: Pick<About, 'stars'>) => a.stars.reduce((x, y) => x + y, 0);
export const average = (a: Pick<About, 'stars'>) => (count(a) ? a.stars.reduce((sum, n, i) => sum + n * (i + 1), 0) / count(a) : 0);
/** Below this, one or two readers decide the score */
export const ENOUGH = 5;

export const known = (b: Book): About | undefined => seen.get(b.id) ?? (b.r || offline || !/^OL\d+W$/.test(b.id) ? blank(b) : undefined);

/** Ratings only: Open Library's descriptions are often publishers' text, so the app never shows them */
async function ask(b: Book): Promise<About> {
  const r = await fetch(`https://openlibrary.org/works/${b.id}/ratings.json`); if (!r.ok) throw new Error(String(r.status));
  const rated = await r.json(), a = { ...blank(b), stars: [1, 2, 3, 4, 5].map((n) => Number(rated?.counts?.[n]) || 0) };
  seen.set(b.id, a);
  return a;
}

/** The book's description and ratings, plus whether they are still on their way */
export function useAbout(b: Book): About & { busy: boolean } {
  const now = known(b), [got, setGot] = useState<{ id: string; a: About }>();
  useEffect(() => {
    if (known(b)) return;
    let live = true;
    ask(b).catch(() => blank(b)).then((a) => { if (live) setGot({ id: b.id, a }); });
    return () => { live = false; };
  }, [b.id]); // eslint-disable-line
  const a = now ?? (got?.id === b.id ? got.a : undefined);
  return { ...(a ?? blank(b)), busy: !a };
}

