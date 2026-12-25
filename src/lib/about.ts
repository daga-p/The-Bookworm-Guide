import { useEffect, useState } from 'react';
import type { Book } from './types';

/** What the book is about, and how readers rated it: number of 1, 2, 3, 4 and 5 star ratings */
export interface About { text: string; stars: number[]; own?: boolean }
type Packed = Record<string, [string, number[], 1?]>;

const NONE: About = { text: '', stars: [] };
let packed: Packed = {};
const seen = new Map<string, About>();

/** Preview builds ship the descriptions; other builds ask Open Library when a book is shown */
export async function loadAbout() {
  if (!import.meta.env.VITE_BUNDLED_COVERS) return;
  try { packed = await (await fetch('./covers/about.json')).json(); } catch { /* fetched one by one instead */ }
}

/** Open Library text is typed by volunteers: take out markup, links and lists of editions, and stop at a sentence */
export function tidy(raw: string, max = 700): string {
  let t = raw.replace(/\r/g, '').split(/\n\s*(?:-{3,}|_{3,}|\*{3,}|={3,})|\n\s*(?:\*\*)?(?:also contained in|contains|contained in|see also|source|preceded by|followed by)\b/i)[0];
  t = t.replace(/<[^>]+>/g, ' ').replace(/^\s*\[\d+\]:.*$/gm, '').replace(/\(?\[([^\]]+)\]\s*(\([^)]*\)|\[[^\]]*\])\)?/g, (_, x: string) => (/^(source|wikipedia|\d+)/i.test(x) ? '' : x)).replace(/\(?https?:\/\/\S+/g, '');
  t = t.replace(/[*_#]+/g, '').replace(/^\s*>\s?/gm, '').replace(/([a-z])([.!?])([A-Z])/g, '$1$2 $3').replace(/(\S)--(\S)/g, '$1, $2').replace(/\s+/g, ' ').trim();
  t = t.replace(/^\(?(?:from (?:the )?(?:inside )?(?:front |back )?(?:cover|publisher|jacket|introduction)(?: flap)?|description comes from[^)]*|amazon\.com review|von der buchrückseite)\)?[.:]*\s*/i, '').replace(/^.{0,90}\bDESCRIPTION:\s*/, '');
  if (t.startsWith('"') && (t.match(/"/g)!.length % 2)) t = t.slice(1);
  if (/^["“][^"“”]*["”]$/.test(t)) t = t.slice(1, -1).trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max), end = Math.max(...['. ', '! ', '? ', '.” ', '." '].map((e) => { const i = cut.lastIndexOf(e); return i < 0 ? -1 : i + e.length - 1; }));
  return end > 120 ? cut.slice(0, end).trim() : cut.slice(0, cut.lastIndexOf(' ')) + '…';
}

export const count = (a: About) => a.stars.reduce((x, y) => x + y, 0);
export const average = (a: About) => (count(a) ? a.stars.reduce((sum, n, i) => sum + n * (i + 1), 0) / count(a) : 0);
/** Below this, one or two readers decide the score */
export const ENOUGH = 10;

export function known(b: Book): About | undefined {
  const hit = seen.get(b.id); if (hit) return hit;
  const p = packed[b.id];
  if (p) return { text: b.about ?? p[0], stars: p[1], own: !!b.about || !!p[2] };
  return Object.keys(packed).length || !/^OL\d+W$/.test(b.id) ? { ...NONE, text: b.about ?? '', own: true } : undefined;
}

async function ask(b: Book): Promise<About> {
  const get = async (path: string) => { const r = await fetch(`https://openlibrary.org/works/${b.id}${path}`); if (!r.ok) throw new Error(String(r.status)); return r.json(); };
  const [work, rated] = await Promise.all([b.about ? null : get('.json'), get('/ratings.json').catch(() => null)]);
  const d = work?.description, a = { text: b.about ?? tidy(typeof d === 'string' ? d : d?.value ?? ''), stars: [1, 2, 3, 4, 5].map((n) => Number(rated?.counts?.[n]) || 0), own: !!b.about };
  seen.set(b.id, a);
  return a;
}

/** The book's description and ratings, plus whether they are still on their way */
export function useAbout(b: Book): About & { busy: boolean } {
  const now = known(b), [got, setGot] = useState<{ id: string; a: About }>();
  useEffect(() => {
    if (known(b)) return;
    let live = true;
    ask(b).catch(() => ({ ...NONE, text: b.about ?? '' })).then((a) => { if (live) setGot({ id: b.id, a }); });
    return () => { live = false; };
  }, [b.id]); // eslint-disable-line
  const a = now ?? (got?.id === b.id ? got.a : undefined);
  return { ...(a ?? { ...NONE, text: b.about ?? '' }), busy: !a };
}

const q = (b: Book) => encodeURIComponent(`${b.t} ${b.a}`);
/** Where to read what other people wrote. These sites don't let other apps show the text. */
export const REVIEW_SITES = [
  { name: 'Goodreads', link: (b: Book) => `https://www.goodreads.com/search?q=${q(b)}` },
  { name: 'StoryGraph', link: (b: Book) => `https://app.thestorygraph.com/browse?search_term=${q(b)}` },
];
