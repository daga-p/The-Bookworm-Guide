import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AUTHORS, GENRES, TOP, WALL, catalogueBook, genreName } from '../../lib/catalogue';
import { choose, ranked, varied } from '../../lib/recommend';
import { DAYS, TIMES, askPermission, canRemind, clock, messages, reminderBook, syncReminders } from '../../lib/reminders';
import { bookOf, getState, patch, unread, update, unwant, useStore, wantBook } from '../../lib/store';
import type { GenreId, Goal, State } from '../../lib/types';
import { Button, Cover, Foot, ICON, Icon, Round, Score, Worm, plural } from '../kit';
import { useNav, type Route } from '../nav';
import { Blurb, Deck, ReadButton, Why, useFive } from './Discover';

const STEPS = ['goal', 'genres', 'authors', 'hundred', 'loved', 'first', 'rhythm'];
const toggle = <T,>(a: T[], x: T) => (a.includes(x) ? a.filter((y) => y !== x) : [...a, x]);

function Top({ step, end }: { step?: string; end?: ReactNode }) {
  const nav = useNav(), at = STEPS.indexOf(step ?? '');
  return (
    <div className="top">
      <Round d={ICON.back} label="Back" onClick={nav.back} />
      {at < 0 ? <span /> : <div className="bars" role="img" aria-label={`Step ${at + 1} of 7`}>{STEPS.map((x, i) => <i key={x} className={i <= at ? 'on' : ''} />)}</div>}
      <span className="end">{end}</span>
    </div>
  );
}
const Title = ({ h, p }: { h: string; p: string }) => <div className="stack"><h1>{h}</h1><p className="lead">{p}</p></div>;

export function Welcome() {
  const nav = useNav();
  return (
    <div className="welcome">
      <div className="wall" aria-hidden="true">
        {WALL.map((c, i) => <div key={i} style={{ animationDuration: `${52 + i * 9}s`, animationDirection: i % 2 ? 'reverse' : 'normal' }}>{[...c, ...c].map((id, k) => <Cover key={k} b={catalogueBook(id)!} w={126} />)}</div>)}
      </div>
      <div className="shade" />
      <div className="say">
        <div className="worm"><Worm pose="read" w={172} /></div>
        <h1>Know what to read next</h1>
        <p style={{ fontSize: 18, lineHeight: 1.4, marginBottom: 8, textWrap: 'balance' }}>Tell us a few books you loved. The Bookworm Guide finds the one after.</p>
        <Button onClick={() => nav.go({ name: 'goal' })}>Get started</Button>
        <p style={{ textAlign: 'center', fontSize: 15 }}>No account. Your books stay on this phone.</p>
      </div>
    </div>
  );
}

const pic = (g: GenreId, i = 0) => catalogueBook(TOP[g][i])!;
const GOALS: { id: Goal; name: string; note: string; g: GenreId }[] = [
  { id: 'next', name: 'Find my next book', note: 'Picks that fit your taste', g: 'fantasy' }, { id: 'more', name: 'Read more often', note: 'Gentle nudges on your days', g: 'literary' }, { id: 'track', name: 'Keep track of books', note: 'Everything you’ve read and want to', g: 'classics' }];
export function GoalStep() {
  const nav = useNav();
  return (
    <>
      <Top step="goal" />
      <div className="sc under">
        <Title h="What brings you here?" p="We’ll set the app up around it." />
        <div className="stack" style={{ gap: 12 }}>{GOALS.map((g) => (
          <button type="button" key={g.id} className="goal gl" onClick={() => { patch({ goal: g.id }); nav.go({ name: 'genres' }); }}>
            <Cover b={pic(g.g, 4)} w={76} style={{ right: 58, top: 34, transform: 'rotate(-8deg)' }} /><Cover b={pic(g.g, 1)} w={84} style={{ right: 12, top: 20, transform: 'rotate(6deg)' }} />
            <b>{g.name}</b><span>{g.note}</span>
          </button>))}
        </div>
      </div>
    </>
  );
}

const GenreTiles = ({ s }: { s: State }) => (
  <div className="two">{GENRES.map((g, i) => {
    const on = s.genres.includes(g.id);
    return <button type="button" key={g.id} className={`tile t${(i * 2 + (i >> 2)) % 5}`} aria-pressed={on} onClick={() => patch({ genres: toggle(s.genres, g.id), avoid: { ...s.avoid, genres: s.avoid.genres.filter((x) => x !== g.id) } })}><b>{g.name}</b><Cover b={pic(g.id)} w={72} />{on && <span className="ok"><Icon d={ICON.check} size={16} w={2.4} /></span>}</button>;
  })}</div>
);
const more = (n: number) => ['Pick three to continue', 'Pick two more', 'Pick one more'][n];
export function GenresStep() {
  const nav = useNav(), s = useStore(), n = s.genres.length;
  return (
    <>
      <Top step="genres" />
      <div className="sc under"><Title h="What do you love reading?" p="Pick at least three." /><GenreTiles s={s} /></div>
      <Foot><Button disabled={n < 3} onClick={() => nav.go({ name: 'authors' })}>{more(n) ?? 'Continue'}</Button></Foot>
    </>
  );
}

function AuthorChips({ s }: { s: State }) {
  const [all, setAll] = useState(false);
  // Chosen when the screen opens, so names don't jump about while tapping
  const list = useMemo(() => { const st = getState(), fit = (a: (typeof AUTHORS)[number]) => a.g.some((g) => st.genres.includes(g)); return [...AUTHORS.filter((a) => st.authors.includes(a.name)), ...AUTHORS.filter((a) => fit(a) && !st.authors.includes(a.name) && (st.genres.includes('smut') || !a.g.includes('smut')))]; }, []);
  return (
    <>
      <div className="chips">{list.slice(0, all ? 60 : 16).map((a) => <button type="button" key={a.name} className="chip gl pickable" aria-pressed={s.authors.includes(a.name)} onClick={() => patch({ authors: toggle(s.authors, a.name) })}><Cover b={catalogueBook(a.b)!} w={40} h={40} />{a.name}</button>)}</div>
      {!all && <Button className="gl" onClick={() => setAll(true)}>Show more authors</Button>}
    </>
  );
}
export function AuthorsStep() {
  const nav = useNav(), s = useStore(), next = () => nav.go({ name: 'hundred' });
  return (
    <>
      <Top step="authors" end={<button type="button" className="end" onClick={next}>Skip</button>} />
      <div className="sc under"><Title h="Any favourite authors?" p="Suggested from your genres." /><AuthorChips s={s} /></div>
      <Foot><Button onClick={next}>{s.authors.length ? `Continue with ${s.authors.length}` : 'Continue'}</Button></Foot>
    </>
  );
}

export function HundredStep() {
  const nav = useNav(), s = useStore();
  const lists = s.genres.includes('classics') ? s.genres : [...s.genres, 'classics' as GenreId];
  const [g, setG] = useState(lists[0]), n = Object.keys(s.read).length;
  const count = (x: GenreId) => TOP[x].filter((id) => s.read[id]).length;
  return (
    <>
      <Top step="hundred" />
      <div className="sc under" style={{ paddingBottom: 180 }}>
        <Title h="Which have you read?" p="Tick them off. We’ll suggest from what’s left." />
        <div className="row" style={{ gap: 8 }}>{lists.map((x) => <button type="button" key={x} className="pill gl pickable" aria-pressed={x === g} onClick={() => setG(x)}>{genreName(x)}{!!count(x) && <i>{count(x)}</i>}</button>)}</div>
        <div className="three" key={g} style={{ gap: 11 }}>{TOP[g].map((id, i) => {
          const b = catalogueBook(id)!, on = !!s.read[id];
          return <button type="button" key={id} className="tick" aria-pressed={on} aria-label={`${b.t} by ${b.a}, read`} onClick={() => update((st) => (on ? unread(st, id) : { ...st, read: { ...st.read, [id]: { r: '', on: '' } }, want: st.want.filter((x) => x !== id) }))}><Cover b={b} /><span className="no">{i + 1}</span>{on && <span className="ok"><Icon d={ICON.check} w={2.4} /></span>}</button>;
        })}</div>
      </div>
      <Foot>
        <Button onClick={() => nav.go({ name: n ? 'loved' : 'match' })}>{n ? `Continue with ${n} read` : 'I haven’t read any of these'}</Button>
        <Button className="plain" onClick={() => nav.go({ name: 'add' })}>Search for another book</Button>
      </Foot>
    </>
  );
}

export function LovedStep() {
  const nav = useNav(), s = useStore(), ids = Object.keys(s.read), any = ids.some((id) => s.read[id].r === 'loved');
  return (
    <>
      <Top step="loved" />
      <div className="sc under">
        <Title h="Which did you love?" p="These count most when we choose for you." />
        <div className="two">{ids.map((id) => { const b = bookOf(s, id)!, on = s.read[id].r === 'loved'; return <button type="button" key={id} className="love" aria-pressed={on} aria-label={`Loved ${b.t}`} onClick={() => update((st) => ({ ...st, read: { ...st.read, [id]: { ...st.read[id], r: on ? '' : 'loved' } } }))}><Cover b={b} w={170} style={{ width: '100%' }} /><span className="ok"><Icon d={ICON.heart} size={24} fill={on} /></span></button>; })}</div>
      </div>
      <Foot><Button onClick={() => nav.go({ name: 'match' })}>{any ? 'Find my match' : 'None of them'}</Button></Foot>
    </>
  );
}

export function MatchStep({ onDone }: { onDone: () => void }) {
  const s = useStore(), read = Object.keys(s.read).length;
  const books = useMemo(() => varied(ranked(getState()), 2, getState()), []);
  useEffect(() => { const t = setTimeout(onDone, 2200); return () => clearTimeout(t); }, [onDone]);
  const bits = [s.genres.length && plural(s.genres.length, 'genre'), s.authors.length && plural(s.authors.length, 'author'), read && plural(read, 'book') + ' you’ve read'].filter(Boolean) as string[];
  return (
    <div className="sc grow" role="status">
      <div className="mid c" style={{ gap: 50, textAlign: 'center' }}>
        <div className="deal" aria-hidden="true">{books.map((p) => <Cover key={p.book.id} b={p.book} w={190} r={14} className="big" />)}</div>
        <div className="stack c"><div className="inch"><Worm pose="inch" w={172} /></div><h1>Finding your match</h1><p className="lead">Reading into {bits.length > 1 ? bits.slice(0, -1).join(', ') + ' and ' + bits.at(-1) : bits[0]}.</p></div>
      </div>
    </div>
  );
}

export function FirstStep() {
  const nav = useNav(), s = useStore(), [i, setI] = useState(0), picks = useFive(s);
  const p = picks[Math.min(i, picks.length - 1)], on = s.want.includes(p.book.id);
  return (
    <>
      <div className="sc" style={{ paddingBottom: 190, gap: 16 }}>
        <div className="stack c"><h1>Your first match</h1><p className="lead">Four more either side. Swipe to see them.</p></div>
        <Deck picks={picks} i={i} onMove={setI} />
        <div className="stack c pick"><h2>{p.book.t}</h2><span>{p.book.a}</span><Score stars={p.book.r} /><Why p={p} /></div>
        <Blurb b={p.book} />
      </div>
      <Foot>
        <div className="two"><ReadButton b={p.book} /><Button className="gl pickable" pressed={on} onClick={() => update((st) => (on ? unwant(st, p.book.id) : wantBook(st, p.book)))}><Icon d={on ? ICON.check : ICON.plus} size={20} w={2.2} />{on ? 'On your list' : 'Want to read'}</Button></div>
        <Button onClick={() => nav.go({ name: 'rhythm' })}>{s.want.length ? 'Continue' : 'Continue without saving'}</Button>
      </Foot>
    </>
  );
}

export function RhythmStep({ editing }: { editing?: boolean }) {
  const nav = useNav(), s = useStore(), r = s.reminders;
  const set = (x: Partial<State['reminders']>) => patch({ reminders: { ...r, ...x } });
  const preview: State = s.want.length || s.current ? s : { ...s, want: choose(s, 'Any', 'Any').books.map((b) => b.id) };
  const b = reminderBook(preview);
  const finish = async (on: boolean) => {
    const allowed = on && r.days.length > 0 && (await askPermission());
    set({ on: allowed });
    if (on && !allowed) nav.say('Your phone is blocking notifications. You can allow them in its settings.');
    void syncReminders(getState());
    if (editing) return nav.back();
    patch({ onboarded: true });
    const land: Route = { name: s.goal === 'track' ? 'library' : 'home' };
    nav.reset(land);
    if (s.goal === 'track') nav.go({ name: 'add' });
  };
  return (
    <>
      <Top step={editing ? undefined : 'rhythm'} />
      <div className="sc under" style={{ paddingBottom: 170, gap: 18 }}>
        <Title h="When do you like to read?" p="We’ll nudge you then, and only then." />
        <div className="nudge gl"><img src="./icon-192.png" width={42} height={42} alt="" /><div><b>The Bookworm Guide<i>{clock(r.time)}</i></b>{messages(preview)[0]}</div>{b && <Cover b={b} w={34} r={6} />}</div>
        <div className="days">{DAYS.map((d, i) => <button type="button" key={d} className="gl pickable" aria-label={d} aria-pressed={r.days.includes(i)} onClick={() => set({ days: toggle(r.days, i) })}>{d[0]}</button>)}</div>
        <div className="two">{TIMES.map((t) => <button type="button" key={t.at} className="time gl pickable" aria-pressed={r.time === t.at} onClick={() => set({ time: t.at })}><b>{clock(t.at)}</b><span>{t.name}</span></button>)}</div>
        <p className="small">Miss a day and nothing is lost. If you stop opening the app, we stop asking.{!canRemind() && ' Reminders arrive once the app is installed from an app store; this web version saves your choice.'}</p>
      </div>
      <Foot>
        <Button disabled={!r.days.length} onClick={() => void finish(true)}>{!r.days.length ? 'Pick at least one day' : editing ? 'Save' : 'Turn on reminders'}</Button>
        <Button className="plain" onClick={() => (editing ? nav.back() : void finish(false))}>{editing ? 'Cancel' : 'Not now'}</Button>
      </Foot>
    </>
  );
}

/** Genres and authors again, from Settings */
export function Tastes() {
  const nav = useNav(), s = useStore(), n = s.genres.length;
  return (
    <>
      <Top />
      <div className="sc under"><Title h="Your tastes" p="Changes show up in Next read straight away." /><h2>Genres</h2><GenreTiles s={s} /><h2>Authors</h2><AuthorChips s={s} /></div>
      <Foot><Button disabled={n < 3} onClick={nav.back}>{more(n) ?? 'Done'}</Button></Foot>
    </>
  );
}
