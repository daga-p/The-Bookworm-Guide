import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { BOOKS, bestRank, findSame, searchCatalogue } from '../../lib/catalogue';
import { backupName, fromBackup, fromGoodreads, reset, toBackup } from '../../lib/backup';
import { searchOpenLibrary } from '../../lib/online';
import { DAYS, askPermission, canRemind, clock, syncReminders } from '../../lib/reminders';
import { COUNTRIES, isCountry, shopFor, shopLink } from '../../lib/shops';
import { bookOf, getState, patch, rateBook, setTotal, startBook, today, turnDown, unread, unwant, update, useStore, wantBook } from '../../lib/store';
import type { Book, OffReason } from '../../lib/types';
import { BookLine, Button, Cover, ICON, Icon, RATINGS, RateRow, Round, Score, Segments, Sheet, Worm, plural } from '../kit';
import { useNav, type SheetState } from '../nav';
import { SearchIcon } from './Discover';

/** One search result: the book itself, and one tap to put it on a shelf or take it off again */
function Result({ b, now, leave }: { b: Book; now?: boolean; leave: () => void }) {
  const nav = useNav(), s = useStore(), read = !!s.read[b.id], want = s.want.includes(b.id), current = s.current === b.id;
  const open = () => { leave(); nav.open(b); };
  const markRead = () => update((st) => (read ? unread(st, b.id) : rateBook(st, b, '')));
  return (
    <li className="hit">
      <button type="button" className="line" aria-label={`${b.t} by ${b.a}`} onClick={open}><Cover b={b} w={62} r={8} /><span className="who"><b>{b.t}</b><span>{b.a}</span><Score stars={b.r} /></span><Icon d={ICON.next} size={18} /></button>
      <div className="two">
        <button type="button" className="pill gl pickable" aria-pressed={read} aria-label={`Already read ${b.t}`} onClick={markRead}><Icon d={ICON.check} size={18} w={2.2} />Already read</button>
        {current ? <span className="pill now"><Icon d={ICON.book} size={18} />Reading now</span>
          : now ? <button type="button" className="pill gl" aria-label={`Start reading ${b.t}`} onClick={() => { update((st) => startBook(st, b)); nav.reset({ name: 'reading' }); }}><Icon d={ICON.book} size={18} />Reading it now</button>
          : <button type="button" className="pill gl pickable" aria-pressed={want} aria-label={`Want to read ${b.t}`} onClick={() => update((st) => (want ? unwant(st, b.id) : wantBook(st, b)))}><Icon d={want ? ICON.check : ICON.plus} size={18} w={2.2} />{want ? 'On your list' : 'Want to read'}</button>}
      </div>
      {read && <div className="how" role="group" aria-label={`How was ${b.t}?`}>{RATINGS.map((x) => { const on = s.read[b.id].r === x.r; return <button type="button" key={x.name} aria-pressed={on} onClick={() => update((st) => rateBook(st, b, on ? '' : x.r))}><Icon d={x.d} size={18} fill={on} />{x.name}</button>; })}</div>}
    </li>
  );
}

/** The last wider search, so that coming back from a book shows the same results at once */
interface Web { q: string; books: Book[]; state: 'busy' | 'ok' | 'off' }
let lastWeb: Web = { q: '', books: [], state: 'ok' };

export function Add({ q: start, now, onQ }: { q?: string; now?: boolean; onQ: (q: string) => void }) {
  const nav = useNav(), s = useStore(), [q, type] = useState(start ?? ''), box = useRef<HTMLInputElement>(null);
  const setQ = (x: string) => { type(x); onQ(x); };
  // Ready to type, unless the reader is coming back to results
  useEffect(() => { if (start === undefined) box.current?.focus({ preventScroll: true }); }, []); // eslint-disable-line
  const [web, setWeb] = useState(lastWeb);
  const term = q.trim();
  const here = useMemo(() => (term ? searchCatalogue(term, Object.values(s.own)) : [...BOOKS].filter((b) => !b.g.includes('smut') && bestRank.has(b.id)).sort((a, b) => bestRank.get(a.id)!.rank - bestRank.get(b.id)!.rank).slice(0, 12)), [term, s.own]);
  useEffect(() => {
    if (term.length < 3 || (lastWeb.q === term && lastWeb.state === 'ok')) { if (term.length > 2) setWeb(lastWeb); return; }
    const stop = new AbortController(), t = setTimeout(() => {
      setWeb({ q: term, books: [], state: 'busy' });
      searchOpenLibrary(term, stop.signal).then((books) => setWeb(lastWeb = { q: term, books, state: 'ok' }), () => { if (!stop.signal.aborted) setWeb({ q: term, books: [], state: 'off' }); });
    }, 450);
    return () => { clearTimeout(t); stop.abort(); };
  }, [term]);
  const online = web.q === term ? web : null;
  const all = [...here, ...(term && online ? online.books : [])].filter((b, i, a) => a.findIndex((x) => x.id === b.id) === i);
  const busy = term.length > 2 && (!online || online.state === 'busy');
  return (
    <>
      <div className="searchtop">
        <label className="find gl"><Icon d={ICON.search} /><span className="sr">Search any book or author</span><input ref={box} type="search" value={q} placeholder="Title or author" autoComplete="off" autoCorrect="off" enterKeyHint="search" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
          {q && <button type="button" className="clear" aria-label="Clear search" onClick={() => { setQ(''); box.current?.focus(); }}><Icon d={ICON.close} size={16} w={2.2} /></button>}</label>
        <button type="button" className="cancel" onClick={nav.back}>Done</button>
      </div>
      <div className="sc grow under" style={{ paddingBottom: 'calc(40px + var(--bot))' }}>
        <h1 className="s">{term ? (all.length ? 'Results' : busy ? 'Searching' : `No match for “${term}”`) : now ? 'What are you reading?' : 'Find a book'}</h1>
        {!term && <p className="lead">{now ? 'Search for it, or pick one below.' : 'Mark it as read, or save it for later. These are books many readers know.'}</p>}
        {!!all.length && <ul className="hits">{all.map((b) => <Result key={b.id} b={b} now={now} leave={() => onQ(q)} />)}</ul>}
        <p className="small" role="status">{busy ? 'Looking further afield…' : term && online?.state === 'off' && all.length ? 'These are from our own shelves. Wider search needs a connection.' : ''}</p>
        {!all.length && !busy && <div className="mid c"><Worm pose="sleep" w={190} /><p className="lead">{online?.state === 'off' ? 'Wider search isn’t reachable right now, but you can still add it yourself.' : 'Check the spelling, or add it yourself.'}</p></div>}
        {term && !busy && <Button className={all.length ? 'gl' : ''} onClick={() => nav.sheet({ kind: 'manual' })}>{all.length ? 'Not here? Add it by hand' : 'Add it by hand'}</Button>}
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
  const nav = useNav(), s = useStore(), r = s.reminders, c = COUNTRIES[s.country], shop = shopFor(s.country, s.shop);
  const [copy, setCopy] = useState(''), [wipe, setWipe] = useState(false), [found, setFound] = useState<ReturnType<typeof fromBackup>>(null);
  const bad = () => nav.say('That file couldn’t be read');
  const toggle = async () => {
    const on = !r.on && (await askPermission());
    if (!r.on && !on) nav.say('Your phone is blocking notifications. You can allow them in its settings.');
    patch({ reminders: { ...r, on } }); void syncReminders(getState());
  };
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
      <div className="sc" style={{ paddingBottom: 40 }}>
        <div className="head"><Round d={ICON.back} label="Back" onClick={nav.back} /><h1>Settings</h1><SearchIcon /></div>
        <Segments label="Look" value={s.theme} onPick={(theme) => patch({ theme })} items={[{ id: 'dark', name: 'Dark' }, { id: 'light', name: 'Light' }]} />
        <div className="stack"><h2>Your tastes</h2><div className="set gl"><div><div><b>Genres and authors</b><span>{plural(s.genres.length, 'genre')}, {plural(s.authors.length, 'author')}</span></div><button type="button" className="do" onClick={() => nav.go({ name: 'tastes' })}>Change</button></div></div></div>
        <div className="stack"><h2>Reminders</h2><div className="set gl">
          <div><div><b>Reading reminders</b><span>{r.days.length ? [...r.days].sort((a, b) => a - b).map((d) => DAYS[d].slice(0, 3)).join(', ') + ' at ' + clock(r.time) : 'No days chosen'}{!canRemind() && '. They arrive once the app is installed from an app store.'}</span></div><button type="button" className="switch" role="switch" aria-checked={r.on} aria-label="Reading reminders" onClick={() => void toggle()} /></div>
          <div><div><b>Days and time</b><span>Three a week, unless you pick more</span></div><button type="button" className="do" onClick={() => nav.go({ name: 'rhythm', editing: true })}>Change</button></div>
        </div></div>
        <div className="stack"><h2>Bookshop</h2><div className="set gl">
          <label><div><b>Country</b><span>Sets your shops and lists</span></div><select value={s.country} onChange={(e) => isCountry(e.target.value) && patch({ country: e.target.value, shop: '' })}>{Object.entries(COUNTRIES).map(([k, x]) => <option key={k} value={k}>{x.name}</option>)}</select></label>
          <label><div><b>Favourite shop</b><span>Opens first</span></div><select value={shop.name} onChange={(e) => patch({ shop: e.target.value })}>{c.shops.map((x) => <option key={x.name}>{x.name}</option>)}</select></label>
        </div></div>
        <div className="stack"><h2>Your books</h2><div className="set gl">
          <div><div><b>Kept on this phone</b><span>There’s no account to sign in to</span></div></div>
          <div><div><b>Save a copy</b><span>For moving to a new phone</span></div><button type="button" className="do" onClick={() => void save()}>Save</button></div>
          <div><div><b>Open a saved copy</b><span>Replaces what’s here now</span></div><label className="do">Choose<input className="sr" type="file" accept=".json,application/json" onChange={(e) => pickFile(e, (t) => { const x = fromBackup(t); x ? setFound(x) : bad(); }, bad)} /></label></div>
          <div><div><b>Bring in Goodreads</b><span>Use the file they give you under My Books, Import and export</span></div><label className="do">Choose<input className="sr" type="file" accept=".csv,text/csv" onChange={(e) => pickFile(e, (t) => { const x = fromGoodreads(getState(), t); if (!x) return bad(); update(() => x.state); nav.say(`Added ${plural(x.read, 'finished book')} and ${x.want} to read`); }, bad)} /></label></div>
          <div><div><b>Start again</b><span>Clears everything in the app</span></div><button type="button" className="do" onClick={() => setWipe(true)}>Clear</button></div>
        </div></div>
        <div className="stack c" style={{ padding: '14px 0', textAlign: 'center' }}><img src="./icon-192.png" width={64} height={64} alt="" style={{ borderRadius: 15 }} /><b>The Bookworm Guide</b><p className="small">Book details and covers from Open Library. Links to shops may earn us a commission.</p></div>
      </div>
      {copy && <Sheet title="Save a copy" onClose={() => setCopy('')}><p className="lead">Copy this text and keep it somewhere safe, such as a note to yourself.</p><label className="field">Your books<textarea readOnly value={copy} onFocus={(e) => e.target.select()} /></label><Button onClick={() => navigator.clipboard.writeText(copy).then(() => { setCopy(''); nav.say('Copied'); }, () => nav.say('Select the text and copy it yourself'))}>Copy</Button></Sheet>}
      {wipe && <Sheet title="Clear everything?" onClose={() => setWipe(false)}><p className="lead">This removes your books, ratings and settings from this phone. Save a copy first if you might want them back.</p><Button onClick={() => { update(reset); void syncReminders(getState()); nav.reset({ name: 'welcome' }); }}>Clear everything</Button><Button className="plain" onClick={() => setWipe(false)}>Keep my books</Button></Sheet>}
      {found && <Sheet title="Open this copy?" onClose={() => setFound(null)}><p className="lead">It has {plural(Object.keys(found.read).length, 'finished book')} and {found.want.length} to read. It replaces what’s in the app now.</p><Button onClick={() => { update(() => ({ ...found, onboarded: true })); setFound(null); void syncReminders(getState()); nav.reset({ name: 'library' }); nav.say('Your books are back'); }}>Open it</Button><Button className="plain" onClick={() => setFound(null)}>Cancel</Button></Sheet>}
    </>
  );
}

const OFFS: { why: OffReason; name: string; say: string }[] = [{ why: 'long', name: 'Too long', say: 'Got it. Shorter ones first' }, { why: 'genre', name: 'Not my genre', say: 'Got it. Fewer like that' }, { why: 'author', name: 'Not this author', say: 'Got it. No more from them' }, { why: 'later', name: 'Just not now', say: 'We’ll hold that one back' }];

export function Sheets({ sheet, close }: { sheet: NonNullable<SheetState>; close: () => void }) {
  const nav = useNav(), s = useStore();
  if (sheet.kind === 'manual') return <Manual close={close} />;
  if (sheet.kind === 'pages') return <Pages close={close} />;
  const b = sheet.book;
  const onBook = nav.route.name === 'book';
  if (sheet.kind === 'shop') return <Shop b={b} close={close} />;
  if (sheet.kind === 'off') return (
    <Sheet title="What put you off?" onClose={close}><p className="lead">Your answer changes what we suggest.</p><div className="stack">
      {OFFS.filter((o) => (o.why !== 'long' || b.p > 0)).map((o) => <button type="button" className="opt" key={o.why} onClick={() => { update((st) => turnDown(st, b, o.why)); close(); if (onBook) nav.back(); nav.say(o.say); }}>{o.name}</button>)}
      <button type="button" className="opt" onClick={() => nav.sheet({ kind: 'rate', book: b })}>I’ve already read it</button></div></Sheet>
  );
  if (sheet.kind === 'rate') return <Sheet title={sheet.undo ? 'Marked as read. How was it?' : 'How was it?'} onClose={close}><BookLine b={b} /><RateRow value={s.read[b.id]?.r || undefined} onPick={(r) => { update((st) => rateBook(st, b, r)); close(); nav.say('Saved to Finished'); }} />{sheet.undo ? <div className="two"><Button className="plain" onClick={() => { sheet.undo!(); close(); }}>Undo</Button><Button className="gl" onClick={close}>Skip rating</Button></div> : <Button className="plain" onClick={() => { update((st) => rateBook(st, b, '')); close(); nav.say('Saved to Finished'); }}>Save without a rating</Button>}</Sheet>;
  const setup = !s.onboarded;
  return (
    <Sheet title="Where does it go?" onClose={close}><BookLine b={b} /><div className="stack">
      <button type="button" className="opt" onClick={() => { update((st) => wantBook(st, b)); close(); nav.say('Saved to your list'); }}><Icon d={ICON.plus} />Want to read</button>
      <button type="button" className="opt" onClick={() => { update((st) => startBook(st, b)); close(); setup ? nav.say('Marked as reading now') : nav.reset({ name: 'reading' }); }}><Icon d={ICON.book} />Reading it now</button>
      <button type="button" className="opt" onClick={() => nav.sheet({ kind: 'rate', book: b })}><Icon d={ICON.check} />Finished it</button></div></Sheet>
  );
}

function Shop({ b, close }: { b: Book; close: () => void }) {
  const s = useStore(), shops = COUNTRIES[s.country].shops, [name, setName] = useState(shopFor(s.country, s.shop).name), shop = shopFor(s.country, name);
  return (
    <Sheet title="Get the book" onClose={close}><BookLine b={b} />
      <div className="stack" role="radiogroup" aria-label="Shop">{shops.map((x) => <button type="button" role="radio" aria-checked={x.name === name} key={x.name} className={`opt ${x.name === name ? 'on' : ''}`} onClick={() => setName(x.name)}><div>{x.name}<small>{x.note}</small></div><span className="dot" /></button>)}</div>
      <a className="btn" href={shopLink(shop, b)} target="_blank" rel="noopener noreferrer sponsored" onClick={() => { patch({ shop: name }); setTimeout(close, 300); }}>Open {shop.name}</a>
      <p className="small" style={{ textAlign: 'center' }}>We may earn a commission if you buy. It never changes what we suggest.</p>
    </Sheet>
  );
}

function Manual({ close }: { close: () => void }) {
  const nav = useNav(), [t, setT] = useState(''), [a, setA] = useState(''), [p, setP] = useState('');
  const ok = t.trim() && a.trim();
  const add = () => { if (!ok) return; nav.sheet({ kind: 'add', book: findSame(t.trim(), a.trim()) ?? { id: 'own-' + Date.now().toString(36), t: t.trim(), a: a.trim(), y: 0, c: 0, p: Math.max(0, Math.min(20000, Math.round(+p) || 0)), g: [], th: [] } }); };
  return (
    <Sheet title="Add it by hand" onClose={close}><form className="stack" style={{ gap: 14 }} onSubmit={(e) => { e.preventDefault(); add(); }}>
      <label className="field">Title<input value={t} onChange={(e) => setT(e.target.value)} /></label><label className="field">Author<input value={a} onChange={(e) => setA(e.target.value)} /></label><label className="field">Pages, if you know<input inputMode="numeric" value={p} onChange={(e) => setP(e.target.value.replace(/\D/g, ''))} /></label>
      <button type="submit" className="btn" disabled={!ok}>Next</button></form></Sheet>
  );
}

function Pages({ close }: { close: () => void }) {
  const s = useStore(), b = bookOf(s, s.current), now = s.progress[s.current], [n, setN] = useState(String(now?.total ?? '')), box = useRef<HTMLInputElement>(null);
  if (!b) return null;
  return (
    <Sheet title="How long is your copy?" onClose={close}><p className="lead">Editions differ. Set the last page of yours and the worm keeps time with it.</p>
      <form className="stack" style={{ gap: 14 }} onSubmit={(e) => { e.preventDefault(); if (+n >= 1) { update((st) => setTotal(st, +n)); close(); } }}><label className="field">Pages<input ref={box} inputMode="numeric" value={n} onChange={(e) => setN(e.target.value.replace(/\D/g, '').slice(0, 5))} /></label><button type="submit" className="btn" disabled={!(+n >= 1)}>Save</button></form></Sheet>
  );
}
