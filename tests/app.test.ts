import { describe, expect, it, vi } from 'vitest';
import { fromBackup, fromGoodreads, parseCsv, toBackup } from '../src/lib/backup';
import { ENOUGH, average, count, known, tidy } from '../src/lib/about';
import thisWeek from '../feed/week.json';
import { BOOKS, GENRES, LISTS, TOP, catalogueBook, findSame, isBuiltIn, searchCatalogue } from '../src/lib/catalogue';
import { readFeed, refreshFeed } from '../src/lib/feed';
import { choose, follow, judge, likeness, ranked, tasteOf, unreadTop, varied } from '../src/lib/recommend';
import { messages, plan, reminderBook } from '../src/lib/reminders';
import { COUNTRIES, shopLink } from '../src/lib/shops';
import { allow, finishCurrent, fresh, isOff, putBack, refuse, logDay, rateBook, revive, setPage, setTotal, startBook, turnDown, wantBook, week } from '../src/lib/store';
import type { State } from '../src/lib/types';

const book = (t: string, a: string) => findSame(t, a)!;
const circe = book('Circe', 'Madeline Miller'), piranesi = book('Piranesi', 'Susanna Clarke');
const reader = (x: Partial<State> = {}): State => ({ ...fresh(), genres: ['fantasy', 'literary', 'sf'], ...x });
const smut = catalogueBook(TOP.smut[0])!;

describe('catalogue', () => {
  it('has 100 known, different books in all 17 lists', () => {
    expect(GENRES).toHaveLength(17);
    for (const g of GENRES) { expect(new Set(TOP[g.id]).size).toBe(100); expect(TOP[g.id].every(catalogueBook)).toBe(true); }
  });
  it('has every book named in the weekly lists', () => {
    for (const r of [...LISTS.buzz, ...LISTS.popular, ...Object.values(LISTS.best).flatMap((b) => b.rows)]) expect(catalogueBook(r.id), r.id).toBeTruthy();
    for (const c of Object.keys(COUNTRIES)) expect(LISTS.best[c as 'uk'].rows.length).toBeGreaterThan(2);
  });
  it('searches without accents, across title and author', () => {
    expect(searchCatalogue('circe miller')[0].id).toBe(circe.id);
    expect(searchCatalogue('stanislaw lem').some((b) => b.t === 'Solaris')).toBe(true);
    expect(searchCatalogue('zzzz')).toEqual([]);
  });
});

describe('suggestions', () => {
  it('explains a pick by the loved book behind it', () => {
    const s = rateBook(reader(), circe, 'loved');
    expect(judge(s, piranesi)).toMatchObject({ why: 'Because you loved Circe', src: { id: circe.id } });
  });
  it('never offers read, turned-down or current books, or smut nobody asked for', () => {
    let s = rateBook(reader(), circe, ''); s = turnDown(s, piranesi, 'later'); s = startBook(s, catalogueBook(TOP.sf[0])!);
    const ids = ranked(s).map((p) => p.book.id);
    for (const id of [circe.id, piranesi.id, TOP.sf[0], smut.id]) expect(ids).not.toContain(id);
    expect(ranked(reader({ genres: ['smut', 'romance', 'crime'] })).slice(0, 40).some((p) => p.book.g.includes('smut'))).toBe(true);
  });
  it('gives five different authors, for any taste', () => {
    for (const g of GENRES) { const five = varied(ranked(reader({ genres: [g.id] }))); expect(five).toHaveLength(5); expect(new Set(five.map((p) => p.book.a)).size).toBe(5); }
  });
  it('learns from what put someone off', () => {
    const s = turnDown(reader(), piranesi, 'author');
    expect(ranked(s).slice(0, 200).some((p) => p.book.a === 'Susanna Clarke')).toBe(false);
    expect(judge(turnDown(reader(), piranesi, 'long'), circe).score).toBeLessThan(judge(reader(), circe).score);
  });
  it('fills the Top 100 row with unread books only', () => {
    const s = rateBook(reader(), catalogueBook(TOP.fantasy[0])!, '');
    expect(unreadTop(s).map((b) => b.id)).not.toContain(TOP.fantasy[0]);
    expect(unreadTop(s)).toHaveLength(10);
  });
  it('picks from the wish list, oldest first, and says when nothing fits', () => {
    const s = wantBook(wantBook(reader(), piranesi), circe);
    expect(choose(s, 'Any', 'Any').books[0].id).toBe(piranesi.id);
    expect(choose(s, 'Short', 'Gentle').exact).toBe(false);
    expect(choose(reader(), 'Short', 'Gripping').books.length).toBeGreaterThan(0);
  });
  it('suggests three books after finishing one', () => { expect(follow(rateBook(reader(), circe, 'loved'), circe)).toHaveLength(3); });
});

describe('learning', () => {
  const at = (s: State, b: { id: string }) => ranked(s).findIndex((p) => p.book.id === b.id);
  const martian = book('The Martian', 'Andy Weir'), hail = book('Project Hail Mary', 'Andy Weir'), gone = book('Gone Girl', 'Gillian Flynn'), none = book('And Then There Were None', 'Agatha Christie');
  it('links books that readers put together, both ways', () => {
    expect(likeness(hail, martian)).toBeGreaterThan(0.8); expect(likeness(martian, hail)).toBe(likeness(hail, martian));
    expect(likeness(hail, circe)).toBeLessThan(0.3);
  });
  it('learns from every kind of signal, loved most', () => {
    const none = judge(reader(), martian).score, by = (['loved', 'liked', '', 'no'] as const).map((r) => judge(rateBook(reader(), hail, r), martian).score);
    expect(by[0]).toBeGreaterThan(by[1]); expect(by[1]).toBeGreaterThan(by[2]); expect(by[2]).toBeGreaterThan(none); expect(by[3]).toBeLessThan(none);
    expect(at(wantBook(reader(), hail), martian)).toBeLessThan(at(reader(), martian));
    expect(judge(rateBook(reader(), hail, ''), martian).why).toBe('Because you read Project Hail Mary');
  });
  it('picks up a genre the reader never chose', () => {
    let s = reader(); expect(varied(ranked(s), 5, s).some((p) => p.book.g.includes('crime'))).toBe(false);
    for (const b of [gone, none, book('In the Woods', 'Tana French')]) s = rateBook(s, b, 'loved');
    expect(varied(ranked(s), 5, s).some((p) => p.book.g.includes('crime'))).toBe(true); expect(tasteOf(s).genres.get('crime')).toBe(1);
  });
  it('counts recent reading more than old', () => {
    const read = (on: string) => judge({ ...reader(), read: { [hail.id]: { r: 'loved', on } } }, martian).score;
    expect(read(new Date().toISOString().slice(0, 10))).toBeGreaterThan(read('2010-01-01'));
  });
  it('learns from a book outside the catalogue through its author', () => {
    const s = rateBook(reader(), { id: 'gr-1', t: 'Rare One', a: 'Agatha  Christie', y: 0, c: 0, p: 0, g: [], th: [] }, 'loved');
    expect(judge(s, none)).toMatchObject({ why: 'Because you loved Rare One' }); expect(at(s, none)).toBeLessThan(at(reader(), none));
  });
  it('keeps every chosen genre in play when one is ahead', () => {
    let s = reader({ genres: ['fantasy', 'crime', 'sf'] }); for (const b of [gone, none]) s = rateBook(s, b, 'loved');
    const five = varied(ranked(s), 5, s); expect(new Set(five.flatMap((p) => p.book.g)).size).toBeGreaterThan(1); expect(five.every((p) => p.book.g.includes('crime'))).toBe(false);
  });
  it('one miss in a chosen genre does not rule the genre out, and "not now" comes back', () => {
    const s = turnDown(reader(), piranesi, 'genre'); expect(s.avoid.genres).toEqual([]); expect(at(s, circe)).toBeGreaterThan(at(reader(), circe));
    expect(turnDown(reader(), gone, 'genre').avoid.genres).toEqual(['crime']);
    expect(isOff(turnDown(reader(), circe, 'later'), circe.id)).toBe(true); expect(isOff(turnDown(reader(), circe, 'later', '2020-01-01'), circe.id)).toBe(false);
    expect(isOff(turnDown(reader(), circe, 'long', '2020-01-01'), circe.id)).toBe(true);
  });
  it('answers "not my genre" straight away, even beside a loved book', () => {
    const loved = rateBook(reader(), hail, 'loved'), sf = (s: State) => varied(ranked(s), 5, s).filter((p) => p.book.g.includes('sf')).length;
    expect(sf(turnDown(loved, martian, 'genre'))).toBeLessThan(sf(loved));
  });
  it('stays quick with a long shelf', () => {
    let s = reader(); BOOKS.slice(0, 500).forEach((b) => { s = rateBook(s, b, 'liked'); });
    ranked(s); const t = performance.now(); ranked({ ...s }); expect(performance.now() - t).toBeLessThan(500);
  });
});

describe('undo', () => {
  it('puts every shelf back, with pages read since then kept', () => {
    const was = setPage(startBook(wantBook(reader(), piranesi), circe), 40), then = setPage(rateBook(startBook(was, piranesi), circe, 'loved'), 12), s = putBack(then, was);
    expect(s).toMatchObject({ current: circe.id, want: was.want, read: {} }); expect(s.progress[circe.id].page).toBe(40);
  });
  it('"Suggest it again" also drops what was ruled out with the book', () => {
    for (const why of ['author', 'genre', 'long', 'later'] as const) {
      const off = turnDown(refuse(reader(), circe), circe, why), s = allow(off, circe);
      expect(isOff(off, circe.id)).toBe(true); expect(isOff(s, circe.id)).toBe(false); expect(s.avoid).toEqual(reader().avoid); expect(s.turned).toEqual({});
    }
  });
});

describe('reading', () => {
  it('keeps the page of a book that is put down', () => {
    let s = setPage(startBook(reader(), circe), 120); s = startBook(s, piranesi);
    expect(s.want).toEqual([circe.id]);
    s = startBook(s, circe);
    expect(s.progress[circe.id].page).toBe(120); expect(s.want).toEqual([piranesi.id]);
  });
  it('keeps pages inside the book', () => {
    const s = startBook(reader(), circe);
    expect(setPage(s, 9999).progress[circe.id].page).toBe(circe.p); expect(setPage(s, -5).progress[circe.id].page).toBe(0);
    expect(setTotal(setPage(s, 300), 200).progress[circe.id]).toEqual({ page: 200, total: 200 });
  });
  it('finishing logs the day and clears the current book', () => {
    const s = finishCurrent(startBook(reader(), circe), '2026-12-25');
    expect(s).toMatchObject({ current: '', days: ['2026-12-25'] }); expect(s.read[circe.id].on).toBe('2026-12-25');
  });
  it('shows a Monday-first week', () => {
    const w = week(logDay(reader(), '2026-12-21'), new Date(2026, 11, 27, 23));
    expect(w[0]).toMatchObject({ d: '2026-12-21', read: true }); expect(w[6]).toMatchObject({ d: '2026-12-27', now: true });
  });
});

describe('reminders', () => {
  const on = { on: true, days: [1, 3, 6], time: '21:30' }, now = new Date(2026, 11, 25, 12);
  it('never names a smut title', () => {
    const s = startBook(wantBook(reader({ reminders: on }), smut), smut);
    expect(reminderBook(s)).toBeUndefined(); expect(messages(s).join()).not.toContain(smut.t);
  });
  it('covers two weeks on the chosen days, then stops', () => {
    const p = plan(reader({ reminders: on }), now);
    expect(p).toHaveLength(6); expect(p.every((x) => [2, 4, 0].includes(x.at.getDay()) && x.at.getHours() === 21)).toBe(true);
    expect(plan(reader(), now)).toEqual([]);
  });
});

describe('moving books in and out', () => {
  it('restores its own copy and refuses anything else', () => {
    const s = wantBook(rateBook(reader(), circe, 'loved'), { id: 'own-1', t: 'Mine', a: 'Me', y: 0, c: 0, p: 10, g: [], th: [] });
    expect(fromBackup(toBackup(s))).toEqual(s);
    expect(fromBackup('{"v":2}')).toBeNull(); expect(fromBackup('nope')).toBeNull();
    expect(revive({ v: 1, want: ['gone'], read: 'x' })).toMatchObject({ want: [], read: {} });
  });
  it('reads quoted CSV', () => { expect(parseCsv('a,"b ""c"", d"\r\n"e\nf",g')).toEqual([['a', 'b "c", d'], ['e\nf', 'g']]); });
  it('brings in a Goodreads export without overwriting', () => {
    const csv = 'Book Id,Title,Author,ISBN,My Rating,Number of Pages,Original Publication Year,Date Read,Exclusive Shelf\n1,Circe,Madeline Miller,"=""1""",5,393,2018,2024/03/01,read\n2,"Small Thing (Saga, #1)",A  Writer,,0,120,2001,,to-read\n3,Piranesi,Susanna Clarke,,1,245,2020,,read\n4,Odd,One,,0,,,,abandoned';
    const r = fromGoodreads(rateBook(reader(), piranesi, 'loved'), csv)!;
    expect(r).toMatchObject({ read: 1, want: 1, skipped: 2 });
    expect(r.state.read[circe.id]).toEqual({ r: 'loved', on: '2024-03-01' }); expect(r.state.read[piranesi.id].r).toBe('loved');
    expect(r.state.own['gr-2']).toMatchObject({ t: 'Small Thing', a: 'A Writer', p: 120 });
    expect(fromGoodreads(fresh(), 'x,y\n1,2')).toBeNull();
  });
});

it('shop links carry the book and stay on https', () => {
  for (const c of Object.values(COUNTRIES)) for (const s of c.shops) { const u = new URL(shopLink(s, circe)); expect(u.protocol).toBe('https:'); expect(u.href.toLowerCase()).toContain('circe'); }
});
it('every book has a title and an author', () => { expect(BOOKS.filter((b) => !b.t || !b.a)).toEqual([]); });

describe('descriptions and ratings', () => {
  it('cleans up volunteer text', () => {
    expect(tidy('**Bold** start.\r\n\r\nSee [this](http://x.y).\r\n----------\r\nAlso contained in:\r\n - Other')).toBe('Bold start. See this.');
    expect(tidy('From the back cover: A girl vanishes. ([source][1])\n\n[1]: https://a.b')).toBe('A girl vanishes.');
    const long = tidy('This is a sentence of words. '.repeat(60)); expect(long.length).toBeLessThanOrEqual(700); expect(long.endsWith('.')).toBe(true);
  });
  it('averages star counts', () => { const a = { stars: [1, 0, 0, 0, 3] }; expect(count(a)).toBe(4); expect(average(a)).toBe(4); expect(average({ stars: [] })).toBe(0); });
  it('never asks for books that are not on Open Library', () => { expect(known({ id: 'own-1', t: 'x', a: 'y', y: 0, c: 0, p: 0, g: [], th: [] })).toMatchObject({ text: '' }); });
  it('has real ratings for most books', () => { expect(BOOKS.filter((b) => count({ stars: b.r ?? [] }) >= ENOUGH).length).toBeGreaterThan(900); });
});

describe('weekly lists', () => {
  const later = { ...thisWeek, week: '2099-01-02', books: [...thisWeek.books, { id: 'x-new', t: 'New', a: 'Someone', y: 2099, c: 0, p: 0, g: ['crime'], th: [] }], buzz: [{ id: 'x-new', why: 'New' }] };
  it('are readable by an app that only knows the Top 100s', () => {
    const top = new Set(Object.values(TOP).flat());
    expect(readFeed(thisWeek, (id) => top.has(id))).toBeTruthy();
  });
  it('are refused when a book is unknown or a country is missing', () => {
    expect(readFeed(later, isBuiltIn)).toBeTruthy();
    expect(readFeed({ ...later, buzz: [{ id: 'x-nobody', why: '' }] }, isBuiltIn)).toBeNull();
    expect(readFeed({ ...later, best: { uk: thisWeek.best.uk } }, isBuiltIn)).toBeNull();
    expect(readFeed('<html>', isBuiltIn)).toBeNull();
  });
  it('are kept when newer, ignored when not, and never throw offline', async () => {
    const box = new Map<string, string>(); vi.stubGlobal('localStorage', { setItem: (k: string, v: string) => box.set(k, v), getItem: (k: string) => box.get(k) ?? null });
    const reply = (x: unknown) => (async () => new Response(JSON.stringify(x))) as typeof fetch;
    await refreshFeed('2099-01-02', isBuiltIn, reply(later)); expect(box.size).toBe(0);
    await refreshFeed(thisWeek.week, isBuiltIn, reply(later)); expect(box.size).toBe(1);
    await refreshFeed(thisWeek.week, isBuiltIn, async () => { throw new Error('offline'); });
    vi.unstubAllGlobals();
  });
  it('leave a copy of a listed book with the reader who saves it', () => {
    const b = later.books.at(-1) as unknown as Parameters<typeof wantBook>[1];
    expect(wantBook(fresh(), b).own['x-new']).toEqual(b);
  });
});
