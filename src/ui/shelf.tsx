import type { ReactNode } from 'react';
import { genreName } from '../lib/catalogue';
import { allow, bookOf, getState, isOff, putBack, rateBook, refuse, startBook, stopReading, unread, unwant, update, useStore, wantBook } from '../lib/store';
import type { Book } from '../lib/types';
import { Cover, ICON, Icon, RATINGS, Round, Score } from './kit';
import { useNav, type Route } from './nav';

/** What a reader can do with a book. Used by every screen, so the same tap always does and says the same. */
export function useShelf(b: Book) {
  const nav = useNav(), s = useStore(), current = s.current === b.id, read = !!s.read[b.id] && !current, want = s.want.includes(b.id) && !current && !read, off = isOff(s, b.id);
  const link = (name: string, run: () => void) => (nav.setup ? undefined : { name, run });
  return {
    current, read, want, off, rating: s.read[b.id]?.r ?? '',
    /** Quiet where the row itself shows the change and asks for the rating */
    toRead(quiet = false) {
      const before = getState();
      if (read) { update((st) => unread(st, b.id)); nav.tell(null); return; }
      update((st) => rateBook(st, b, st.read[b.id]?.r ?? ''));
      nav.tell(quiet ? null : { text: `${b.t} is marked as read. How was it?`, ask: 'rate', book: b, undo: () => update((st) => putBack(st, before)) });
    },
    toWant(quiet = false) {
      const before = getState();
      if (want) { update((st) => unwant(st, b.id)); nav.tell(null); return; }
      update((st) => wantBook(read ? unread(st, b.id) : current ? stopReading(st) : st, b));
      nav.tell(quiet && !read && !current ? null : { text: 'Saved to Want to read', act: link('See list', () => nav.list('want')), undo: read || current ? () => update((st) => putBack(st, before)) : undefined });
    },
    start(then?: 'open') {
      const before = getState(), old = before.current && before.current !== b.id ? bookOf(before, before.current) : undefined;
      if (current) { update(stopReading); nav.tell(null); return; }
      update((st) => startBook(st, b));
      if (then) nav.reset({ name: 'reading' });
      const text = old ? `Started. ${old.t} is back on Want to read` : 'Started';
      nav.tell(then ? { text, undo: () => update((st) => putBack(st, before)) } : { text, act: link('Open Reading', () => nav.reset({ name: 'reading' })) });
    },
    refuse() {
      const before = getState();
      if (off) { update((st) => allow(st, b)); nav.say('We can suggest it again'); return; }
      update((st) => refuse(st, b));
      nav.tell({ text: `We won’t suggest ${b.t} again. Why?`, ask: 'why', book: b, undo: () => update((st) => putBack(st, before)) });
    },
  };
}

/** The two buttons every suggestion has */
export function ShelfButtons({ b }: { b: Book }) {
  const x = useShelf(b);
  return <>
    <button type="button" className="btn gl pickable" aria-pressed={x.read} onClick={() => x.toRead()}><Icon d={ICON.check} size={20} w={2.2} />Already read</button>
    <button type="button" className={`btn pickable ${x.want ? 'gl' : ''}`} aria-pressed={x.want} onClick={() => x.toWant()}><Icon d={x.want ? ICON.check : ICON.plus} size={20} w={2.2} />Want to read</button>
  </>;
}

/** A book in any list: the book itself, one tap to shelve it or take it off again, and a rating once it's read */
export function BookRow({ b, rank, now, children, leave }: { b: Book; rank?: number; now?: boolean; children?: ReactNode; leave?: () => void }) {
  const nav = useNav(), x = useShelf(b);
  return (
    <li className="hit">
      <button type="button" className="line" aria-label={`${rank ? `Number ${rank}, ` : ''}${b.t} by ${b.a}`} onClick={() => { leave?.(); nav.open(b); }}>
        <span className="ranked"><Cover b={b} w={62} r={8} />{rank && <i>{rank}</i>}</span><span className="who"><b>{b.t}</b><span>{b.a}</span><Score b={b} />{children}</span><Icon d={ICON.next} size={18} />
      </button>
      <div className={x.read || x.current || now ? 'two' : 'two no'}>
        <button type="button" className="pill gl pickable" aria-pressed={x.read} aria-label={`Already read ${b.t}`} onClick={() => x.toRead(true)}><Icon d={ICON.check} size={18} w={2.2} />Already read</button>
        {x.current ? <span className="pill now"><Icon d={ICON.book} size={18} />Reading now</span>
          : now ? <button type="button" className="pill gl" aria-label={`Reading now ${b.t}`} onClick={() => x.start('open')}><Icon d={ICON.book} size={18} />Reading now</button>
          : <button type="button" className="pill gl pickable" aria-pressed={x.want} aria-label={`Want to read ${b.t}`} onClick={() => x.toWant(true)}><Icon d={x.want ? ICON.check : ICON.plus} size={18} w={2.2} />Want to read</button>}
        {!x.read && !x.current && !now && <button type="button" className="pill gl pickable" aria-pressed={x.off} aria-label={`Not for me: ${b.t}`} onClick={x.refuse}><Icon d={ICON.down} size={20} /></button>}
      </div>
      {x.read && <HowWas b={b} />}
    </li>
  );
}

/** Three ratings in a line. Tapping the chosen one takes it off. */
export function HowWas({ b, onPick }: { b: Book; onPick?: (name: string) => void }) {
  const s = useStore(), r = s.read[b.id]?.r ?? '';
  return (
    <div className="stack" style={{ gap: 6 }}>
      {!r && !onPick && <span className="small">How was it? You can skip this.</span>}
      <div className="how" role="group" aria-label={`How was ${b.t}?`}>{RATINGS.map((x) => { const on = r === x.r; return <button type="button" key={x.name} aria-pressed={on} onClick={() => { update((st) => rateBook(st, b, on ? '' : x.r)); onPick?.(x.name); }}><Icon d={x.d} size={18} fill={on} />{x.name}</button>; })}</div>
    </div>
  );
}

// ---- the top row
const NAMES: Partial<Record<Route['name'], string>> = { home: 'Home', next: 'Next read', tops: 'Top 100', reading: 'Reading', library: 'Library', choose: 'Pick for me', settings: 'Settings', charts: 'Trending', add: 'Search', finish: 'Finished', hundred: 'Your books', loved: 'Your books' };
const nameOf = (r?: Route) => (!r ? 'Back' : r.name === 'toplist' ? genreName(r.genre) : r.name === 'year' ? `${r.year} bestsellers` : r.name === 'author' ? r.author : NAMES[r.name] ?? 'Back');

/** On the five tabs: search, and the way to Settings */
export function TabTop() {
  const nav = useNav();
  return <div className="searchtop"><SearchBar /><Round d={ICON.tune} size={56} label="Settings" onClick={() => nav.go({ name: 'settings' })} /></div>;
}
export function SearchBar() {
  const nav = useNav();
  return <button type="button" className="find gl" onClick={() => nav.go({ name: 'add' })}><Icon d={ICON.search} /><span>Search any book or author</span></button>;
}
/** On screens opened from another: back to where the reader was, by name */
export function BackTop() {
  const nav = useNav(), to = nameOf(nav.from);
  return (
    <div className="searchtop between">
      <button type="button" className="gl backto" aria-label={to === 'Back' ? to : `Back to ${to}`} onClick={nav.back}><Icon d={ICON.back} />{to}</button>
      {!nav.setup && nav.from?.name !== 'add' && <Round d={ICON.search} label="Search any book or author" onClick={() => nav.go({ name: 'add' })} />}
    </div>
  );
}
