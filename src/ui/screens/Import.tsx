import { useEffect, useRef, useState, type ReactNode } from 'react';
import { loadEditions } from '../../lib/editions';
import { bring, decode, lookUp, onShelf, readFile, unknown, type Plan, type Row, type Source } from '../../lib/import';
import { getState, putBack, update } from '../../lib/store';
import { Button, Cover, ICON, Icon, Segments, Worm, plural } from '../kit';
import { useNav } from '../nav';
import { BackTop } from '../shelf';

const HOW: Record<Source, { steps: ReactNode[]; note: string }> = {
  Goodreads: { steps: ['Open goodreads.com in your browser and sign in. Their app can’t do this.', <>Go to <b>My Books</b>, then <b>Import and export</b>.</>, <>Tap <b>Export Library</b>, wait a moment, then save the file.</>], note: 'Can’t see Import and export? Ask your browser for the desktop site.' },
  StoryGraph: { steps: [<>In StoryGraph, open <b>Manage Account</b>.</>, <>Choose the option to export your library.</>, 'They’ll email you when it’s ready. Save the file, then come back here.'], note: 'You’ll find this page again in Settings.' },
  Babelio: { steps: ['Open babelio.com in your browser and sign in. Their app can’t do this.', <>Go to your settings and choose <b>Exporter ma bibliothèque</b>.</>, 'Save the file. Your wishlist is a second file, so bring that in too.'], note: 'Choose the files one after the other.' },
};

function Group({ name, says, rows }: { name: string; says?: string; rows: Row[] }) {
  if (!rows.length) return null;
  return (
    <div className="stack">
      <h2>{name} <span className="many">{rows.length}</span></h2>
      {says && <p className="small">{says}</p>}
      <div className="row" style={{ gap: 10 }}>{rows.slice(0, 20).map(({ b }) => <Cover key={b.id} b={b} w={92} alt={`${b.t} by ${b.a}`} />)}{rows.length > 20 && <span className="more gl">and {rows.length - 20} more</span>}</div>
    </div>
  );
}

/** Bring in a reading history from another app: how to get the file, then what's in it, then one tap to add it */
export function BringIn() {
  const nav = useNav(), [from, setFrom] = useState<Source>('Goodreads'), [plan, setPlan] = useState<Plan | null>(null), [state, setState] = useState<'' | 'reading' | 'bad' | 'gone'>('');
  const [now, setNow] = useState(''), [web, setWeb] = useState<'' | 'done' | 'off' | { done: number; of: number }>(''), stop = useRef<AbortController>(undefined), top = useRef<HTMLHeadingElement>(null);
  useEffect(() => () => stop.current?.abort(), []);
  const show = (p: Plan) => {
    setPlan(p); setState(''); setWeb('');
    const reading = onShelf(p, 'now'); setNow(getState().current || reading.length !== 1 ? '' : reading[0].b.id);
    setTimeout(() => { top.current?.closest('.sc')?.scrollTo(0, 0); top.current?.focus({ preventScroll: true }); });
  };
  const open = async (f?: File) => {
    if (!f) return;
    setState('reading');
    try { const [bytes] = await Promise.all([f.arrayBuffer(), loadEditions()]), p = readFile(getState(), decode(bytes)); if (p) show(p); else setState('bad'); } catch { setState('gone'); }
  };
  const look = async () => {
    if (!plan) return;
    stop.current?.abort(); const c = (stop.current = new AbortController());
    setWeb({ done: 0, of: 0 });
    try { setPlan(await lookUp(getState(), plan, c.signal, (done, of) => setWeb({ done, of }))); setWeb('done'); } catch { if (!c.signal.aborted) setWeb('off'); }
  };
  const add = () => {
    if (!plan) return;
    const before = getState(), n = plan.rows.length;
    update((s) => bring(s, plan, now));
    nav.back();
    nav.tell({ text: `Added ${plural(n, 'book')} from ${plan.from}`, undo: () => update((s) => ({ ...putBack(s, before), own: before.own })) });
  };
  const picker = (label: string, quiet?: boolean) => <label className={`btn ${quiet ? 'gl' : ''}`} style={{ cursor: 'pointer' }}>{label}<input className="sr" type="file" accept=".csv,.txt,text/csv,text/plain,text/comma-separated-values,application/vnd.ms-excel" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void open(f); }} /></label>;

  if (plan) {
    const reading = onShelf(plan, 'now'), strange = unknown(plan), can = strange.filter((r) => r.isbn).length, n = plan.rows.length, holds = !!getState().current, busy = typeof web === 'object';
    return (
      <>
        <BackTop />
        <div className="sc under">
          <div className="stack"><h1 className="s" ref={top} tabIndex={-1} style={{ outline: 'none' }}>{n ? `${plural(n, 'book')} from ${plan.from}` : 'Nothing new in this file'}</h1>
            <p className="lead">{n ? 'Nothing is added until you say so.' : plan.already ? 'Every book in it is already on your shelves here.' : 'We couldn’t find any books to add.'}</p></div>
          {!!n && <Button disabled={busy} onClick={add}><Icon d={ICON.check} size={20} w={2.2} />Add {plural(n, 'book')}</Button>}
          {!!reading.length && <div className="stack">
            <h2>Reading now <span className="many">{reading.length}</span></h2>
            <p className="small">{holds ? 'You’re already reading a book here. Pick one of these to swap to it, or leave them for Want to read.' : reading.length > 1 ? 'We follow one book at a time. Which one? The others go to Want to read.' : 'This one opens on your Reading tab.'}</p>
            {(reading.length > 1 || holds) && <div className="stack" role="radiogroup" aria-label="Which are you reading now?">{[...reading.slice(0, 12).map(({ b }) => ({ id: b.id, t: b.t, a: b.a })), { id: '', t: holds ? 'Keep my current book' : 'None of these', a: '' }].map((x) => <button type="button" role="radio" key={x.id} aria-checked={now === x.id} className={`opt ${now === x.id ? 'on' : ''}`} onClick={() => setNow(x.id)}><div>{x.t}{x.a && <small>{x.a}</small>}</div><span className="dot" /></button>)}</div>}
            {reading.length === 1 && !holds && <div className="row"><Cover b={reading[0].b} w={92} alt={`${reading[0].b.t} by ${reading[0].b.a}`} /></div>}
          </div>}
          <Group name="Already read" rows={onShelf(plan, 'read')} />
          <Group name="Want to read" rows={onShelf(plan, 'want')} />
          <Group name="Not finished" says="These stay off your shelves. We’ll suggest fewer books like them." rows={onShelf(plan, 'off')} />
          {!!strange.length && <div className="card gl stack">
            <b>We don’t know {strange.length === 1 ? 'one of these' : `${strange.length} of these`} yet</b>
            <p className="small">{web === 'done' ? 'Open Library couldn’t help with the rest. You can still add them, without a cover.' : web === 'off' ? 'Open Library can’t be reached right now. You can add them without a cover, or try again.' : can ? `You can add them anyway, without a cover. Or look ${can === 1 ? 'it' : 'them'} up online: that sends ${can === 1 ? 'its book number' : 'their book numbers'} to Open Library, and nothing else.` : 'You can add them anyway, without a cover.'}</p>
            {!!can && web !== 'done' && <Button className="gl" disabled={busy} onClick={() => void look()}>{busy ? (web.of > 20 ? `Looking up ${web.done} of ${web.of}` : 'Looking up') : web === 'off' ? 'Try again' : 'Look up online'}</Button>}
          </div>}
          {!!(plan.already + plan.skipped) && <p className="small">{[plan.already && `${plural(plan.already, 'book')} already on your shelves here, left as ${plan.already === 1 ? 'it is' : 'they are'}.`, plan.skipped && `${plural(plan.skipped, 'line')} we couldn’t place.`].filter(Boolean).join(' ')}</p>}
          {picker('Choose a different file', true)}
        </div>
      </>
    );
  }
  const how = HOW[from];
  return (
    <>
      <BackTop />
      <div className="sc under">
        <div className="stack"><h1 className="s">Bring in your books</h1><p className="lead">Your other app can give you a file of everything you’ve read. We read it on this phone.</p></div>
        <Segments label="Which app?" value={from} onPick={setFrom} items={(Object.keys(HOW) as Source[]).map((id) => ({ id, name: id }))} />
        <ol className="how-to">{how.steps.map((x, i) => <li key={from + i}><span>{x}</span></li>)}</ol>
        <p className="small">{how.note}</p>
        {picker(state === 'reading' ? 'Reading your file' : 'Choose your file')}
        <div role="status">{state === 'bad' && <div className="card gl stack"><b>That doesn’t look like a file from these apps</b><p className="small">It should end in .csv, just as it was downloaded. Opening it in Excel first can damage it.</p></div>}{state === 'gone' && <div className="card gl stack"><b>That file couldn’t be opened</b><p className="small">Try downloading it again, then choose the new one.</p></div>}</div>
        <div className="c stack"><Worm pose="read" w={150} /></div>
      </div>
    </>
  );
}
