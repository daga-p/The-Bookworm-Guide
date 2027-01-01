import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { useSyncExternalStore } from 'react';
import { catalogueBook, isBuiltIn } from './catalogue';
import type { Book, Country, OffReason, Rating, State } from './types';

const KEY = 'bookworm-guide:v1';

export const guessCountry = (lang = typeof navigator === 'undefined' ? 'en-GB' : navigator.language): Country => {
  const l = lang.toLowerCase();
  return l === 'en-us' ? 'us' : l.startsWith('de') ? 'de' : l.startsWith('es') ? 'es' : l.startsWith('fr') ? 'fr' : l.startsWith('pl') ? 'pl' : 'uk';
};

export const fresh = (): State => ({
  v: 1, onboarded: false, goal: '', genres: [], authors: [], read: {}, want: [], off: [], turned: {}, avoid: { authors: [], genres: [], maxPages: 0 }, shown: [],
  current: '', progress: {}, days: [], reminders: { on: false, days: [1, 3, 6], time: '21:30' }, country: guessCountry(), shop: '', theme: 'dark', own: {},
});

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
/** Accepts a saved or restored state, filling gaps and dropping anything of the wrong shape. Null if it isn't ours. */
export function revive(x: unknown): State | null {
  if (!isObj(x) || x.v !== 1) return null;
  const base = fresh() as unknown as Record<string, unknown>;
  for (const k of Object.keys(base)) {
    const v = x[k], d = base[k];
    if (v === undefined) continue;
    if (Array.isArray(d) ? Array.isArray(v) : isObj(d) ? isObj(v) : typeof v === typeof d) base[k] = isObj(d) && isObj(v) ? { ...d, ...v } : v;
  }
  const s = base as unknown as State;
  const known = (id: string) => !!(catalogueBook(id) ?? s.own[id]);
  s.want = s.want.filter(known);
  s.read = Object.fromEntries(Object.entries(s.read).filter(([id, e]) => known(id) && isObj(e)));
  if (s.current && !known(s.current)) s.current = '';
  return s;
}

function load(): State {
  try { return revive(JSON.parse(localStorage.getItem(KEY) ?? 'null')) ?? fresh(); } catch { return fresh(); }
}

let state = load();
let saved = true;
const subs = new Set<() => void>();
export const getState = () => state;

/** iOS may clear a web view's storage when the phone is short of space, so the installed app keeps a second copy */
const twin = Capacitor.isNativePlatform();
let writing: ReturnType<typeof setTimeout> | undefined;
export async function restore() {
  if (!twin) return;
  try {
    if (localStorage.getItem(KEY)) return;
    const { value } = await Preferences.get({ key: KEY }), old = value && revive(JSON.parse(value));
    if (old) { state = old; localStorage.setItem(KEY, value); }
  } catch (e) { console.warn('The second copy could not be read', e); }
}
export function flush() {
  if (!twin) return;
  clearTimeout(writing); void Preferences.set({ key: KEY, value: JSON.stringify(state) }).catch((e) => console.warn('The second copy could not be saved', e));
}

export const savedOk = () => saved;
export function update(fn: (s: State) => State) {
  state = fn(state);
  try { localStorage.setItem(KEY, JSON.stringify(state)); saved = true; } catch { saved = false; }
  if (twin) { clearTimeout(writing); writing = setTimeout(flush, 300); }
  subs.forEach((f) => f());
}
export const patch = (p: Partial<State>) => update((s) => ({ ...s, ...p }));
export const useStore = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, getState, getState);

export const bookOf = (s: State, id: string): Book | undefined => catalogueBook(id) ?? s.own[id];
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const without = (a: string[], id: string) => a.filter((x) => x !== id);
/** Keep a copy of a book that isn't built into the app (added by hand, found online or from a weekly list), so its shelf entry survives */
const keep = (s: State, b: Book): State => (isBuiltIn(b.id) ? s : { ...s, own: { ...s.own, [b.id]: b } });

// Pure changes, one per thing a reader can do
export const wantBook = (s: State, b: Book): State => (s.want.includes(b.id) ? s : { ...keep(s, b), want: [b.id, ...s.want], off: without(s.off, b.id) });
export const unwant = (s: State, id: string): State => ({ ...s, want: without(s.want, id) });
export const rateBook = (s: State, b: Book, r: Rating): State => ({
  ...keep(s, b), read: { ...s.read, [b.id]: { r, on: s.read[b.id]?.on ?? '' } }, want: without(s.want, b.id), current: s.current === b.id ? '' : s.current,
});
export const unread = (s: State, id: string): State => { const read = { ...s.read }; delete read[id]; return { ...s, read }; };
export const startBook = (s: State, b: Book): State => {
  const want = without(s.want, b.id);
  // The book being put down goes back on the list with its page kept
  return { ...keep(s, b), current: b.id, want: s.current && s.current !== b.id ? [s.current, ...want] : want, progress: { ...s.progress, [b.id]: s.progress[b.id] ?? { page: 0, total: b.p || 300 } } };
};
export const setPage = (s: State, page: number): State => {
  const p = s.progress[s.current]; if (!p) return s;
  return { ...s, progress: { ...s.progress, [s.current]: { ...p, page: Math.max(0, Math.min(p.total, Math.round(page))) } } };
};
export const setTotal = (s: State, total: number): State => {
  const p = s.progress[s.current]; if (!p || !(total >= 1)) return s;
  const n = Math.min(20000, Math.round(total));
  return { ...s, progress: { ...s.progress, [s.current]: { total: n, page: Math.min(p.page, n) } } };
};
export const logDay = (s: State, day = today()): State => (s.days.includes(day) ? s : { ...s, days: [...s.days, day] });
export const finishCurrent = (s: State, day = today()): State => {
  if (!s.current) return s;
  const id = s.current, progress = { ...s.progress }; delete progress[id];
  return logDay({ ...s, current: '', progress, read: { ...s.read, [id]: { r: s.read[id]?.r ?? '', on: day } } }, day);
};
export const turnDown = (s: State, b: Book, why: OffReason, day = today()): State => ({
  ...keep(s, b), off: [...without(s.off, b.id), b.id], turned: { ...s.turned, [b.id]: { why, on: day } }, want: without(s.want, b.id),
  avoid: {
    authors: why === 'author' ? [...without(s.avoid.authors, b.a), b.a] : s.avoid.authors,
    // One miss in a genre the reader chose only counts against books like it. Elsewhere it rules the genre out.
    genres: why === 'genre' && b.g[0] && !s.genres.includes(b.g[0]) && !s.avoid.genres.includes(b.g[0]) ? [...s.avoid.genres, b.g[0]] : s.avoid.genres,
    maxPages: why === 'long' && b.p ? Math.min(s.avoid.maxPages || Infinity, b.p) : s.avoid.maxPages,
  },
});

/** Not for me, with no reason given yet */
export const refuse = (s: State, b: Book): State => ({ ...keep(s, b), off: [...without(s.off, b.id), b.id], want: without(s.want, b.id) });
/** Suggest it again: drops the no and whatever was ruled out because of it */
export const allow = (s: State, b: Book): State => {
  const why = s.turned[b.id]?.why, turned = { ...s.turned }; delete turned[b.id];
  return { ...s, off: without(s.off, b.id), turned, avoid: {
    authors: why === 'author' ? without(s.avoid.authors, b.a) : s.avoid.authors, genres: why === 'genre' ? s.avoid.genres.filter((g) => g !== b.g[0]) : s.avoid.genres,
    maxPages: why === 'long' && s.avoid.maxPages === b.p ? 0 : s.avoid.maxPages,
  } };
};
/** Put the book down without finishing it. Its page is kept. */
export const stopReading = (s: State): State => ({ ...s, current: '' });
/** Undo: every shelf as it was. Pages read since then stay. */
export const putBack = (s: State, b: State): State => ({ ...s, read: b.read, want: b.want, off: b.off, turned: b.turned, avoid: b.avoid, current: b.current, progress: { ...b.progress, ...s.progress } });

/** "Just not now" lasts two months. Every other no is for good. */
export const isOff = (s: State, id: string, now = Date.now()) => s.off.includes(id) && !(s.turned[id]?.why === 'later' && now - Date.parse(s.turned[id].on) > 60 * 864e5);

/** Monday-first week of the given day, with which days were read */
export function week(s: State, now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const d = today(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
    return { d, read: s.days.includes(d), now: d === today(now) };
  });
}
