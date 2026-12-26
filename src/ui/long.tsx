import { useEffect, useRef, useState } from 'react';
import type { Page } from '../lib/online';
import type { Book } from '../lib/types';

/** Shows a long list a stretch at a time, and calls for more as the reader nears its end */
export function useStretch(total: number, key: string, onEnd?: () => void) {
  const [n, setN] = useState(30), end = useRef<HTMLDivElement>(null), last = useRef(onEnd); last.current = onEnd;
  useEffect(() => setN(30), [key]);
  useEffect(() => {
    const el = end.current; if (!el) return;
    const o = new IntersectionObserver((x) => { if (!x.some((e) => e.isIntersecting)) return; if (n < total) setN(n + 30); else last.current?.(); }, { root: el.closest('.sc'), rootMargin: '900px' });
    o.observe(el); return () => o.disconnect();
  }, [n, total, key]);
  return { n, end: <div ref={end} aria-hidden="true" style={{ height: 1, flex: 'none' }} /> };
}

export interface Web { key: string; books: Book[]; page: number; more: boolean; state: 'busy' | 'ok' | 'off' }
const kept = new Map<string, Web>(), none = (key: string): Web => ({ key, books: [], page: 0, more: true, state: 'busy' });
/** Wider search, page by page. Results are kept, so coming back from a book shows them at once. */
export function useWeb(key: string, get: (page: number, signal: AbortSignal) => Promise<Page>, wait = 0) {
  const [web, setWeb] = useState<Web>(() => kept.get(key) ?? none(key)), now = web.key === key ? web : kept.get(key) ?? none(key), stop = useRef<AbortController>(undefined), asking = useRef(false);
  const put = (w: Web) => { if (kept.size > 20) kept.clear(); kept.set(key, w); setWeb(w); };
  const next = (from: Web) => {
    if (!key || asking.current || !from.more) return;
    const s = stop.current!; asking.current = true; setWeb({ ...from, state: 'busy' });
    get(from.page + 1, s.signal).then((p) => { if (s.signal.aborted) return; asking.current = false; put({ key, books: [...from.books, ...p.books], page: from.page + 1, more: p.more, state: 'ok' }); }, () => { if (s.signal.aborted) return; asking.current = false; setWeb({ ...from, state: 'off' }); });
  };
  useEffect(() => {
    stop.current = new AbortController(); asking.current = false;
    const had = kept.get(key); setWeb(had ?? none(key));
    const t = key && !had ? setTimeout(() => next(none(key)), wait) : undefined, s = stop.current;
    return () => { clearTimeout(t); s.abort(); };
  }, [key]); // eslint-disable-line
  return { ...now, onEnd: () => { if (now.state === 'ok') next(now); } };
}
