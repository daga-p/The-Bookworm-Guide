import { App as Phone } from '@capacitor/app';
import { LocalNotifications } from '@capacitor/local-notifications';
import { StatusBar, Style } from '@capacitor/status-bar';
import { useCallback, useEffect, useMemo, useRef, useState, type TouchEvent } from 'react';
import { canRemind, syncReminders } from '../lib/reminders';
import { bookOf, flush, getState, savedOk, useStore } from '../lib/store';
import { ICON, Icon } from './kit';
import { MessageBar } from './message';
import { NavContext, SETUP, type Message, type Nav, type Route, type SheetState } from './nav';
import { BookPage, Finish, Library, Reading, TopList, Tops } from './screens/Books';
import { YearList } from './screens/Years';
import { Charts, Choose, NextRead } from './screens/Discover';
import { Home } from './screens/Home';
import { Add, Author, Manual, Settings, Shop } from './screens/More';
import { BringIn } from './screens/Import';
import { AuthorsStep, GenresStep, HundredStep, LovedStep, Match, RhythmStep, Tastes, Times, Welcome } from './screens/Onboarding';

const TABS = [{ name: 'home', label: 'Home', d: ICON.home }, { name: 'next', label: 'Next read', d: ICON.spark }, { name: 'tops', label: 'Top 100', d: ICON.cup }, { name: 'reading', label: 'Reading', d: ICON.book }, { name: 'library', label: 'Library', d: ICON.shelf }] as const;
/** These cover the tabs. Each has its way out at the top right. */
const COVERS: Route['name'][] = ['welcome', ...SETUP, 'add', 'manual', 'finish'];
const AMBIENT: Partial<Record<Route['name'], number>> = { home: 1, genres: 1, authors: 2, hundred: 3, loved: 4, rhythm: 1, match: 0, import: 3, times: 1, tops: 2, year: 4, charts: 4, book: 3, choose: 1, finish: 2, library: 4, add: 1, author: 1, manual: 1, settings: 2, tastes: 1 };

export function App() {
  const s = useStore();
  const [stack, setStack] = useState<Route[]>(() => [{ name: getState().onboarded ? 'home' : 'welcome' }]);
  const [sheet, setSheet] = useState<SheetState>(null), [message, setMessage] = useState<Message | null>(null), [card, setCard] = useState(0), [shelf, setShelf] = useState<'want' | 'done'>('want');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined), route = stack[stack.length - 1], scroll = useRef(new Map<Route, number>()), box = useRef<HTMLDivElement>(null);

  const tell = useCallback((m: Message | null) => { setMessage(m); clearTimeout(timer.current); if (m) timer.current = setTimeout(() => setMessage(null), m.ask ? 12000 : m.act || m.undo ? 7000 : 3000); }, []);
  const say = useCallback((text: string) => tell({ text }), [tell]);
  const leave = useCallback(() => { setSheet(null); tell(null); const el = box.current?.querySelector('.sc'); return el ? el.scrollTop : 0; }, [tell]);
  const back = useCallback(() => { leave(); setStack((x) => (x.length > 1 ? x.slice(0, -1) : x)); }, [leave]);
  const go = useCallback((r: Route) => { const y = leave(); setStack((x) => { scroll.current.set(x[x.length - 1], y); return [...x, r]; }); }, [leave]);
  const reset = useCallback((r: Route) => { leave(); setCard(0); setStack([r]); }, [leave]);
  const setup = stack.some((r) => SETUP.includes(r.name));
  const nav = useMemo<Nav>(() => ({ route, from: stack[stack.length - 2], setup, go, reset, back, tell, say, sheet: setSheet, open: (b) => go({ name: 'book', id: b.id, book: b }), list: (x) => { setShelf(x); reset({ name: 'library' }); } }), [route, stack, setup, go, reset, back, tell, say]);

  // Coming back to a screen puts it where it was
  useEffect(() => { const y = scroll.current.get(route), el = box.current?.querySelector('.sc'); if (y && el) el.scrollTop = y; }, [route]);
  // Reminders follow what the reader is reading and saving
  useEffect(() => { const t = setTimeout(() => void syncReminders(getState()), 800); return () => clearTimeout(t); }, [s.current, s.want, s.progress, s.reminders]);
  // Going to the background is the last safe moment to save. Coming back is when old reminders are replaced.
  useEffect(() => {
    if (!canRemind()) return;
    const h = Phone.addListener('appStateChange', ({ isActive }) => { if (isActive) void syncReminders(getState()); else flush(); });
    return () => void h.then((x) => x.remove());
  }, []);
  // A tapped reminder opens the book it was about, with Home behind it
  useEffect(() => {
    if (!canRemind()) return;
    const h = LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
      const id = notification.extra?.book, b = id && getState().onboarded ? bookOf(getState(), id) : undefined;
      if (b) { reset({ name: 'home' }); go({ name: 'book', id: b.id, book: b }); }
    });
    return () => void h.then((x) => x.remove());
  }, [reset, go]);
  const latest = useRef({ sheet, depth: stack.length }); latest.current = { sheet, depth: stack.length };
  useEffect(() => {
    if (!canRemind()) return;
    const h = Phone.addListener('backButton', () => { if (latest.current.sheet) setSheet(null); else if (latest.current.depth > 1) back(); else void Phone.exitApp(); });
    return () => void h.then((x) => x.remove());
  }, [back]);
  useEffect(() => { document.querySelector('meta[name=theme-color]')?.setAttribute('content', s.theme === 'dark' ? '#1a0a33' : '#fdf1fa'); if (canRemind()) void StatusBar.setStyle({ style: s.theme === 'dark' ? Style.Dark : Style.Light }).catch(() => {}); }, [s.theme]);
  useEffect(() => { if (!savedOk()) say('Your changes can’t be saved in this browser'); }, [s, say]);

  // What was typed stays with the screen, so coming back from a book finds the same results
  const typed = useCallback((q: string) => setStack((x) => { const top = x[x.length - 1]; return top.name === 'add' ? [...x.slice(0, -1), { ...top, q }] : x; }), []);
  const screen = (() => {
    switch (route.name) {
      case 'welcome': return <Welcome />;
      case 'genres': return <GenresStep />;
      case 'authors': return <AuthorsStep />;
      case 'hundred': return <HundredStep />;
      case 'loved': return <LovedStep />;
      case 'rhythm': return <RhythmStep />;
      case 'match': return <Match blocked={route.blocked} />;
      case 'import': return <BringIn />;
      case 'times': return <Times />;
      case 'tastes': return <Tastes />;
      case 'home': return <Home />;
      case 'next': return <NextRead at={card} setAt={setCard} first={route.first} />;
      case 'charts': return <Charts list={route.list} onList={(list) => setStack((x) => [...x.slice(0, -1), { name: 'charts', list }])} />;
      case 'choose': return <Choose />;
      case 'tops': return <Tops />;
      case 'toplist': return <TopList genre={route.genre} yearly={route.yearly} onView={(yearly) => setStack((x) => [...x.slice(0, -1), { name: 'toplist', genre: route.genre, yearly }])} />;
      case 'year': return <YearList genre={route.genre} year={route.year} onYear={(year) => setStack((x) => [...x.slice(0, -1), { name: 'year', genre: route.genre, year }])} />;
      case 'book': return <BookPage id={route.id} found={route.book} />;
      case 'reading': return <Reading />;
      case 'finish': return <Finish id={route.id} before={route.before} />;
      case 'library': return <Library tab={shelf} onTab={setShelf} />;
      case 'add': return <Add q={route.q} now={route.now} onQ={typed} />;
      case 'author': return <Author key={route.author} name={route.author} />;
      case 'manual': return <Manual t={route.t} now={route.now} />;
      case 'settings': return <Settings />;
    }
  })();
  // The tab the reader set out from stays lit, however deep they go
  const tab = stack[0].name, showTabs = !COVERS.includes(route.name) && !setup, wash = route.name === 'next' ? card % 5 : AMBIENT[route.name] ?? 0;
  // A swipe from the left edge goes back, as everywhere else on an iPhone
  const edge = useRef<{ x: number; y: number } | null>(null);
  const down = (e: TouchEvent) => { const t = e.touches[0]; edge.current = t.clientX < 24 && e.touches.length === 1 && !sheet && stack.length > 1 ? { x: t.clientX, y: t.clientY } : null; };
  const up = (e: TouchEvent) => { const a = edge.current, t = e.changedTouches[0]; edge.current = null; if (a && t.clientX - a.x > 70 && Math.abs(t.clientY - a.y) < 60) back(); };

  return (
    <NavContext.Provider value={nav}>
      <div className="app" data-theme={s.theme} ref={box} onTouchStart={down} onTouchEnd={up}>
        {[0, 1, 2, 3, 4].map((i) => <div key={i} aria-hidden="true" className={`am a${i}`} style={{ opacity: i === wash ? 1 : 0 }} />)}
        <main key={stack.length + route.name} style={{ display: 'contents' }} inert={!!sheet}>{screen}</main>
        {showTabs && <div className="tabs" inert={!!sheet}>
          <nav className="gl" aria-label="Main">{TABS.map((t) => <button type="button" key={t.name} aria-current={t.name === tab ? 'page' : undefined} onClick={() => reset({ name: t.name })}><Icon d={t.d} size={22} />{t.label}</button>)}</nav>
        </div>}
        {sheet && <Shop b={sheet.book} close={() => setSheet(null)} />}
        <MessageBar m={message} low={!showTabs && !SETUP.includes(route.name)} />
      </div>
    </NavContext.Provider>
  );
}
