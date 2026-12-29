import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { findSame } from '../../lib/catalogue';
import { backupName, fromBackup, reset, toBackup } from '../../lib/backup';
import { altTitles, bookByIsbn, isbn13, isbnCore, loadEditions } from '../../lib/editions';
import { openLibraryBy, searchOpenLibrary } from '../../lib/online';
import { canRemind, syncReminders } from '../../lib/reminders';
import { canScan, scan } from '../../lib/scan';
import { authorsNamed, booksBy, join, loadShelves, searchShelves, shelvesReady } from '../../lib/shelves';
import { COUNTRIES, earns, isCountry, shopFor, shopLink, shopsIn } from '../../lib/shops';
import { getState, patch, today, update, useStore } from '../../lib/store';
import type { Book } from '../../lib/types';
import { BookLine, Button, ICON, Icon, Segments, Sheet, Worm, plural } from '../kit';
import { useStretch, useWeb } from '../long';
import { useNav } from '../nav';
import { BackTop, BookRow, useShelf } from '../shelf';
import { rowsOf } from './Discover';
import { RemindMe } from './Onboarding';

export function Add({ q: start, now, onQ }: { q?: string; now?: boolean; onQ: (q: string) => void }) {
  const nav = useNav(), [q, type] = useState(start ?? ''), box = useRef<HTMLInputElement>(null);
  const setQ = (x: string) => { type(x); onQ(x); };
  // Ready to type, unless the reader is coming back to results
  useEffect(() => { if (start === undefined) box.current?.focus({ preventScroll: true }); }, []); // eslint-disable-line
  // The long list and titles in other languages arrive a moment after the screen does
  const [known, setKnown] = useState(altTitles.size), [ready, setReady] = useState(shelvesReady() ? 'yes' : '');
  useEffect(() => { void loadEditions().then(() => setKnown(altTitles.size), () => {}); void loadShelves().then(() => setReady('yes'), () => setReady('no')); }, []);
  const term = q.trim(), core = isbnCore(term), isbn = core === undefined ? '' : isbn13(core);
  const camera = async () => {
    const r = await scan(); if (!r) return;
    if ('problem' in r) nav.say(r.problem === 'camera' ? 'The camera is off for this app. You can allow it in your phone’s settings.' : 'The scanner didn’t open. Try again, or type the title.');
    else if (isbnCore(r.code) === undefined) nav.say('That’s not a book’s number. Look for the barcode starting with 978.');
    else setQ(r.code);
  };
  // Looking through a long list takes a moment, so typing goes first
  const asked = useDeferredValue(term);
  const { books: here, as } = useMemo(() => {
    if (isbn) return { books: [bookByIsbn(isbn)].filter((b) => !!b), as: undefined };
    if (asked) return searchShelves(asked, Object.values(getState().own), altTitles);
    return { books: rowsOf(getState(), 'week').map((r) => r.book), as: undefined };
  }, [asked, isbn, known, ready]);
  const web = useWeb(term.length > 2 ? term : '', (page, signal) => searchOpenLibrary(term, page, signal), 450);
  const all = useMemo(() => (term ? join(here, web.books) : here), [here, web.books, term]);
  const people = useMemo(() => (asked && !isbn && !now ? authorsNamed(as ?? asked, here) : []), [asked, as, isbn, now, here]);
  const list = useStretch(all.length, term, web.onEnd), busy = asked !== term || (!!term && !ready) || (term.length > 2 && web.state === 'busy');
  return (
    <>
      <div className="searchtop">
        <label className="find gl"><Icon d={ICON.search} /><span className="sr">Search any book or author</span><input ref={box} type="search" value={q} placeholder="Title or author" autoComplete="off" autoCorrect="off" enterKeyHint="search" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
          {q && <button type="button" className="clear" aria-label="Clear search" onClick={() => { setQ(''); box.current?.focus(); }}><Icon d={ICON.close} size={16} w={2.2} /></button>}{!q && canScan() && <button type="button" className="clear" aria-label="Scan a barcode" onClick={() => void camera()}><Icon d={ICON.scan} size={24} /></button>}</label>
        <button type="button" className="cancel" onClick={nav.back}>Done</button>
      </div>
      <div className="sc grow under" style={{ paddingBottom: 'calc(40px + var(--bot))' }}>
        <h1 className="s">{term ? (all.length ? 'Results' : busy ? 'Searching' : isbn ? 'We don’t know this one' : `No match for “${term}”`) : now ? 'What are you reading?' : 'Find a book'}</h1>
        {!term && <p className="lead">{now ? 'Search for it, or pick one below.' : 'Mark it as read, or save it for later.'}</p>}
        {!term && !now && <button type="button" className="link" style={{ margin: '-8px 0' }} onClick={() => nav.go({ name: 'import' })}>Bring in books from another app</button>}
        {!!term && !!all.length && <p className="small" role="status">{as ? `Showing matches for “${as}”.` : web.more && web.state !== 'off' ? `${all.length.toLocaleString('en-GB')} so far. Keep scrolling for more.` : plural(all.length, 'book')}</p>}
        {people.map((x) => <button type="button" key={x.name} className="gl invite" onClick={() => { onQ(q); nav.go({ name: 'author', author: x.name }); }}><span><b>{x.name}</b>See all their books</span><Icon d={ICON.next} size={20} /></button>)}
        {!term && <h2>This week’s bestsellers</h2>}
        {!!all.length && <ul className="hits">{all.slice(0, list.n).map((b) => <BookRow key={b.id} b={b} now={now} leave={() => onQ(q)} />)}</ul>}
        {list.end}
        <p className="small" role="status">{!term ? '' : busy ? 'Looking further afield…' : web.state === 'off' && term.length > 2 && all.length ? 'These are the books stored in the app. Looking further needs a connection.' : ''}</p>
        {!all.length && !busy && <div className="mid c"><Worm pose="sleep" w={190} /><p className="lead">{web.state === 'off' && term.length > 2 ? 'Wider search isn’t reachable right now, but you can still add it yourself.' : isbn ? 'Try its title, or add it yourself.' : 'Check the spelling, or add it yourself.'}</p></div>}
        {isbn && canScan() && <Button onClick={() => void camera()}><Icon d={ICON.scan} />Scan another</Button>}
        {term && !busy && <Button className={all.length ? 'gl' : ''} onClick={() => { onQ(q); nav.go({ name: 'manual', t: isbn ? '' : term, now }); }}>{all.length ? 'Not here? Add it by hand' : 'Add it by hand'}</Button>}
      </div>
    </>
  );
}

type Order = 'read' | 'new' | 'az';
/** Everything by one author */
export function Author({ name }: { name: string }) {
  const s = useStore(), [ready, setReady] = useState(shelvesReady()), [order, setOrder] = useState<Order>('read');
  useEffect(() => { void loadShelves().then(() => setReady(true), () => setReady(true)); }, []);
  const web = useWeb('by ' + name, (page, signal) => openLibraryBy(name, page, signal));
  const all = useMemo(() => {
    const books = join(booksBy(name, Object.values(getState().own)), web.books);
    return order === 'new' ? books.sort((a, b) => b.y - a.y) : order === 'az' ? books.sort((a, b) => a.t.localeCompare(b.t)) : books;
  }, [name, web.books, order, ready]);
  const list = useStretch(all.length, order, web.onEnd), done = all.filter((b) => s.read[b.id]).length, busy = !ready || web.state === 'busy';
  return (
    <>
      <BackTop />
      <div className="sc under">
        <h1 className="s">{name}</h1>
        <p className="lead">{plural(all.length, 'book')}{web.more && web.state !== 'off' ? ' so far' : ''}{done ? `, ${done} read` : ''}</p>
        <Segments<Order> label="Order" value={order} onPick={setOrder} items={[{ id: 'read', name: 'Most read' }, { id: 'new', name: 'Newest' }, { id: 'az', name: 'A to Z' }]} />
        <ul className="hits">{all.slice(0, list.n).map((b) => <BookRow key={b.id} b={b} />)}</ul>
        {list.end}
        <p className="small" role="status">{busy ? 'Looking for more…' : web.state === 'off' ? 'These are the books stored in the app. Looking further needs a connection.' : ''}</p>
      </div>
    </>
  );
}

function pickFile(e: ChangeEvent<HTMLInputElement>, done: (text: string) => void, fail: () => void) {
  const f = e.target.files?.[0]; e.target.value = '';
  if (f) f.text().then(done, fail);
}

async function shareFile(path: string, data: string) {
  const { uri } = await Filesystem.writeFile({ path, data, directory: Directory.Cache, encoding: Encoding.UTF8 });
  await Share.share({ title: 'The Bookworm Guide', files: [uri] });
}

export function Settings() {
  const nav = useNav(), s = useStore(), shop = shopFor(s.country, s.shop);
  const [copy, setCopy] = useState(''), [wipe, setWipe] = useState(false), [found, setFound] = useState<ReturnType<typeof fromBackup>>(null);
  const bad = () => nav.say('That file couldn’t be read');
  const save = async () => {
    const data = toBackup(getState()), filename = backupName(today());
    try {
      if (window.claude) { const d = await Promise.race([window.claude.use('downloads'), new Promise<null>((ok) => setTimeout(() => ok(null), 3000))]); if (d) { await d.save({ filename, data }); return; } setCopy(data); return; }
      const file = new File([data], filename, { type: 'application/json' });
      if (canRemind()) { await shareFile(filename, data); return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) { if (!/cancel/i.test(String(e))) setCopy(data); }
  };
  return (
    <>
      <BackTop />
      <div className="sc under">
        <h1>Settings</h1>
        <Segments label="Look" value={s.theme} onPick={(theme) => patch({ theme })} items={[{ id: 'dark', name: 'Dark' }, { id: 'light', name: 'Light' }]} />
        <div className="stack"><h2>Your tastes</h2><div className="set gl"><div><div><b>Genres and authors</b><span>{plural(s.genres.length, 'genre')}, {plural(s.authors.length, 'author')}</span></div><button type="button" className="do" onClick={() => nav.go({ name: 'tastes' })}>Change</button></div></div></div>
        <div className="stack"><h2>Reminders</h2><div className="set gl">
          <RemindMe />
          <div><div><b>Days and time</b><span>Three a week, unless you pick more</span></div><button type="button" className="do" onClick={() => nav.go({ name: 'times' })}>Change</button></div>
        </div></div>
        <div className="stack"><h2>Bookshop</h2><div className="set gl">
          <label><div><b>Country</b><span>Sets your shops and lists</span></div><select value={s.country} onChange={(e) => isCountry(e.target.value) && patch({ country: e.target.value, shop: '' })}>{Object.entries(COUNTRIES).map(([k, x]) => <option key={k} value={k}>{x.name}</option>)}</select></label>
          <label><div><b>Favourite shop</b><span>Opens first</span></div><select value={shop.name} onChange={(e) => patch({ shop: e.target.value })}>{shopsIn(s.country).map((x) => <option key={x.name}>{x.name}</option>)}</select></label>
        </div></div>
        <div className="stack"><h2>Your books</h2><div className="set gl">
          <div><div><b>Kept on this phone</b><span>There’s no account to sign in to</span></div></div>
          <div><div><b>Save a copy</b><span>For moving to a new phone</span></div><button type="button" className="do" onClick={() => void save()}>Save</button></div>
          <div><div><b>Open a saved copy</b><span>Replaces what’s here now</span></div><label className="do">Choose<input className="sr" type="file" accept=".json,application/json" onChange={(e) => pickFile(e, (t) => { const x = fromBackup(t); x ? setFound(x) : bad(); }, bad)} /></label></div>
          <div><div><b>Bring in books from another app</b><span>Goodreads, StoryGraph or Babelio</span></div><button type="button" className="do" onClick={() => nav.go({ name: 'import' })}>Start</button></div>
          <div><div><b>Start again</b><span>Clears everything in the app</span></div><button type="button" className="do" onClick={() => setWipe(true)}>Clear</button></div>
        </div></div>
        <div className="stack"><h2>About</h2><div className="set gl">
          <div><div><b>Help and contact</b><span>Opens our website</span></div><a className="do" href="https://bookwormguide.netlify.app/support" target="_blank" rel="noopener noreferrer" aria-label="Open help and contact">Open</a></div>
          <div><div><b>Privacy policy</b><span>Opens our website</span></div><a className="do" href="https://bookwormguide.netlify.app/privacy" target="_blank" rel="noopener noreferrer" aria-label="Open privacy policy">Open</a></div>
        </div></div>
        <div className="stack c" style={{ padding: '14px 0', textAlign: 'center' }}><img src="./icon-192.png" width={64} height={64} alt="" style={{ borderRadius: 15 }} /><b>The Bookworm Guide</b><p className="small">Book details and covers from Open Library. Links to shops may earn us a commission.</p></div>
      </div>
      {copy && <Sheet title="Save a copy" onClose={() => setCopy('')}><p className="lead">Copy this text and keep it somewhere safe, such as a note to yourself.</p><label className="field">Your books<textarea readOnly value={copy} onFocus={(e) => e.target.select()} /></label><Button onClick={() => navigator.clipboard.writeText(copy).then(() => { setCopy(''); nav.say('Copied'); }, () => nav.say('Select the text and copy it yourself'))}>Copy</Button></Sheet>}
      {wipe && <Sheet title="Clear everything?" onClose={() => setWipe(false)}><p className="lead">This removes your books, ratings and settings from this phone. Save a copy first if you might want them back.</p><Button onClick={() => { update(reset); void syncReminders(getState()); nav.reset({ name: 'welcome' }); }}>Clear everything</Button><Button className="plain" onClick={() => setWipe(false)}>Keep my books</Button></Sheet>}
      {found && <Sheet title="Open this copy?" onClose={() => setFound(null)}><p className="lead">It has {plural(Object.keys(found.read).length, 'finished book')} and {found.want.length} to read. It replaces what’s in the app now.</p><Button onClick={() => { update(() => ({ ...found, onboarded: true })); setFound(null); void syncReminders(getState()); nav.reset({ name: 'library' }); nav.say('Your books are back'); }}>Open it</Button><Button className="plain" onClick={() => setFound(null)}>Cancel</Button></Sheet>}
    </>
  );
}

export function Shop({ b, close }: { b: Book; close: () => void }) {
  const s = useStore(), [shops] = useState(() => shopsIn(s.country)), [name, setName] = useState(shopFor(s.country, s.shop).name), shop = shops.find((x) => x.name === name) ?? shops[0];
  return (
    <Sheet title="Get the book" onClose={close}><BookLine b={b} />
      <div className="stack" role="radiogroup" aria-label="Shop">{shops.map((x) => <button type="button" role="radio" aria-checked={x.name === name} key={x.name} className={`opt ${x.name === name ? 'on' : ''}`} onClick={() => setName(x.name)}><div>{x.name}<small>{x.note}</small></div><span className="dot" /></button>)}</div>
      <a className="btn" href={shopLink(shop, b)} target="_blank" rel={`noopener noreferrer${earns(shop) ? ' sponsored' : ''}`} onClick={() => { patch({ shop: name }); setTimeout(close, 300); }}>Open {shop.name}</a>
      <p className="small" style={{ textAlign: 'center' }}>{shop.terms ?? 'Opens the shop’s search in your browser.'}</p>
    </Sheet>
  );
}

/** A book that search can't find. Either button saves it and goes back to the results. */
export function Manual({ t: start = '', now }: { t?: string; now?: boolean }) {
  const nav = useNav(), [t, setT] = useState(start), [a, setA] = useState(''), [p, setP] = useState(''), ok = !!t.trim() && !!a.trim();
  const id = useMemo(() => 'own-' + Date.now().toString(36), []);
  const b: Book = findSame(t.trim(), a.trim()) ?? { id, t: t.trim(), a: a.trim(), y: 0, c: 0, p: Math.max(0, Math.min(20000, Math.round(+p) || 0)), g: [], th: [] };
  const shelf = useShelf(b);
  return (
    <>
      <BackTop />
      <div className="sc under"><h1 className="s">Add it by hand</h1>
        <label className="field">Title<input value={t} onChange={(e) => setT(e.target.value)} /></label><label className="field">Author<input value={a} onChange={(e) => setA(e.target.value)} /></label><label className="field">Pages, if you know<input inputMode="numeric" value={p} onChange={(e) => setP(e.target.value.replace(/\D/g, ''))} /></label>
        {!ok && <p className="small">Add a title and an author to save it.</p>}
        <div className="two">
          <Button className="gl" disabled={!ok} onClick={() => { nav.back(); if (!shelf.read) shelf.toRead(); }}><Icon d={ICON.check} size={20} w={2.2} />Already read</Button>
          {now ? <Button disabled={!ok} onClick={() => shelf.start('open')}><Icon d={ICON.book} size={20} />Reading now</Button> : <Button disabled={!ok} onClick={() => { nav.back(); if (!shelf.want) shelf.toWant(); }}><Icon d={ICON.plus} size={20} w={2.2} />Want to read</Button>}
        </div>
      </div>
    </>
  );
}
