/** Loads book covers from Open Library and keeps them on the phone.
 *  Open Library passes each request on to the Internet Archive, which passes it on again, and lets browsers keep the picture for only three hours.
 *  So newer covers are asked for at the Archive directly, a few at a time, and stored. */
export type Size = 'M' | 'L';

const AT_ONCE = 14, KEEP = 2000, WAIT = 12_000, PAUSE = 60_000;
const usual = (c: number, z: Size) => `https://covers.openlibrary.org/b/id/${c}-${z}.jpg?default=false`;
/** Where to ask, best first. Covers from number 8,000,000 are in the Archive's zip files. */
export function addresses(c: number, z: Size): string[] {
  if (c < 8_000_000) return [usual(c, z)];
  const n = String(c).padStart(10, '0'), box = `${z.toLowerCase()}_covers_${n.slice(0, 4)}`;
  return [`https://archive.org/download/${box}/${box}_${n.slice(4, 6)}.zip/${n}-${z}.jpg`, usual(c, z)];
}

// ---- kept on the phone
interface Kept { k: string; at: number; type: string; data: ArrayBuffer }
const asked = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
let opened: Promise<IDBDatabase | null> | undefined;
const db = () => (opened ??= new Promise<IDBDatabase | null>((ok) => {
  try {
    const r = indexedDB.open('covers', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('covers', { keyPath: 'k' }).createIndex('at', 'at');
    r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => ok(null);
  } catch { ok(null); }
}));
async function take(k: string): Promise<Blob | null> {
  try {
    const d = await db(); if (!d) return null;
    const x = await asked(d.transaction('covers').objectStore('covers').get(k)) as Kept | undefined;
    return x ? new Blob([x.data], { type: x.type }) : null;
  } catch { return null; }
}
async function keep(k: string, b: Blob) {
  try {
    const data = await b.arrayBuffer(), d = await db();
    if (d) await asked(d.transaction('covers', 'readwrite').objectStore('covers').put({ k, at: Date.now(), type: b.type, data } satisfies Kept));
  } catch { /* it's loaded again next time */ }
}
/** Lets the oldest go once there are too many */
async function tidy() {
  try {
    const d = await db(); if (!d) return;
    const s = d.transaction('covers', 'readwrite').objectStore('covers'); let extra = await asked(s.count()) - KEEP;
    if (extra <= 0) return;
    const r = s.index('at').openCursor(); r.onsuccess = () => { const c = r.result; if (c && extra-- > 0) { c.delete(); c.continue(); } };
  } catch { /* nothing to tidy */ }
}

// ---- loading
/** Some records hold a shop's tiny "No image available" picture. The book's own coloured cover is better. */
export const isBlank = (bytes: number, w: number, h: number) => bytes < 3000 && w <= 60 && w > h;
async function blank(b: Blob) {
  if (b.size >= 3000) return false;
  try { const i = await createImageBitmap(b), r = isBlank(b.size, i.width, i.height); i.close(); return r; } catch { return false; }
}
async function fetchOne(c: number, z: Size): Promise<Blob | null> {
  for (const url of addresses(c, z)) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(WAIT), credentials: 'omit' });
      if (!r.ok) continue;
      const b = await r.blob(); if (b.type.startsWith('image/') && b.size > 500 && !await blank(b)) return b;
    } catch { /* the next address */ }
  }
  return null;
}
interface Job { k: string; c: number; z: Size; wanted: number; done: ((src: string | null) => void)[] }
const ready = new Map<string, string>(), failed = new Map<string, number>(), jobs = new Map<string, Job>(), line: Job[] = [];
let busy = 0;
const run = () => {
  while (busy < AT_ONCE && line.length) {
    const i = line.findIndex((x) => x.wanted > 0), j = line.splice(i < 0 ? 0 : i, 1)[0]; busy++;
    void fetchOne(j.c, j.z).then((b) => {
      busy--; jobs.delete(j.k); let src: string | null = null;
      if (b) { src = URL.createObjectURL(b); ready.set(j.k, src); void keep(j.k, b); } else failed.set(j.k, Date.now());
      j.done.forEach((f) => f(src)); run();
    });
  }
};
const key = (c: number, z: Size) => `${c}-${z}`;
/** The picture, if it's already in memory */
export const at = (c: number, z: Size) => ready.get(key(c, z));
/** Calls back with the picture, or null if it can't be had. What it returns stops the wait, and the request too if it hasn't started. */
export function load(c: number, z: Size, done: (src: string | null) => void, soon = true): () => void {
  const k = key(c, z), had = ready.get(k); let on = true, job: Job | undefined;
  const tell = (src: string | null) => { if (on) done(src); };
  if (had) { done(had); return () => {}; }
  if (Date.now() - (failed.get(k) ?? 0) < PAUSE) { done(null); return () => {}; }
  void take(k).then((b) => {
    if (!on) return;
    if (b) { const src = ready.get(k) ?? URL.createObjectURL(b); ready.set(k, src); tell(src); return; }
    if (ready.has(k)) { tell(ready.get(k)!); return; }
    job = jobs.get(k);
    if (!job) { job = { k, c, z, wanted: 0, done: [] }; jobs.set(k, job); line.push(job); }
    if (soon) job.wanted++;
    job.done.push(tell); run();
  });
  return () => {
    if (!on) return; on = false;
    if (!job) return;
    if (soon) job.wanted--;
    job.done = job.done.filter((f) => f !== tell);
    if (!job.done.length && line.includes(job)) { line.splice(line.indexOf(job), 1); jobs.delete(k); }
  };
}
/** Gets covers the reader is likely to see next, after everything that's on screen */
export function ahead(list: number[], z: Size = 'M') { if (import.meta.env.VITE_BUNDLED_COVERS) return; for (const c of new Set(list)) if (c) load(c, z, () => {}, false); }

/** Opens the connections early, so that the first covers don't wait for them */
export function warm() {
  for (const href of ['https://archive.org', 'https://covers.openlibrary.org']) { const l = document.createElement('link'); l.rel = 'preconnect'; l.crossOrigin = 'anonymous'; l.href = href; document.head.append(l); }
  setTimeout(() => void tidy(), 20_000);
}

// ---- near the screen
const watchers = new Map<Element | null, IntersectionObserver>(), calls = new WeakMap<Element, () => void>();
const scroller = (el: Element) => { for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflow)) return p; return null; };
/** Calls back once the element is within a screen or so of being seen */
export function whenNear(el: Element, f: () => void): () => void {
  const root = scroller(el); let o = watchers.get(root);
  if (!o) {
    for (const r of watchers.keys()) if (r && !r.isConnected) { watchers.get(r)!.disconnect(); watchers.delete(r); }
    o = new IntersectionObserver((all, me) => { for (const x of all) if (x.isIntersecting) { me.unobserve(x.target); calls.get(x.target)?.(); } }, { root, rootMargin: '700px' });
    watchers.set(root, o);
  }
  calls.set(el, f); o.observe(el); const w = o;
  return () => { calls.delete(el); w.unobserve(el); };
}
