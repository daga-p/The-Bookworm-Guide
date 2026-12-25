import { describe, expect, it } from 'vitest';
import { fromBackup, fromGoodreads, parseCsv, toBackup } from '../src/lib/backup';
import { average, count, known, tidy } from '../src/lib/about';
import { BOOKS, GENRES, LISTS, TOP, catalogueBook, findSame, searchCatalogue } from '../src/lib/catalogue';
import { choose, follow, judge, ranked, unreadTop, varied } from '../src/lib/recommend';
import { messages, plan, reminderBook } from '../src/lib/reminders';
import { COUNTRIES, shopLink } from '../src/lib/shops';
import { finishCurrent, fresh, logDay, rateBook, revive, setPage, setTotal, startBook, turnDown, wantBook, week, writeNote } from '../src/lib/store';
import type { State } from '../src/lib/types';

const book = (t: string, a: string) => findSame(t, a)!;
const circe = book('Circe', 'Madeline Miller'), piranesi = book('Piranesi', 'Susanna Clarke');
const reader = (x: Partial<State> = {}): State => ({ ...fresh(), genres: ['fantasy', 'literary', 'sf'], ...x });
const smut = catalogueBook(TOP.smut[0])!;

describe('catalogue', () => {
  it('has 100 known, different books in all 13 lists', () => {
    expect(GENRES).toHaveLength(13);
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

describe('descriptions and reviews', () => {
  it('cleans up volunteer text', () => {
    expect(tidy('**Bold** start.\r\n\r\nSee [this](http://x.y).\r\n----------\r\nAlso contained in:\r\n - Other')).toBe('Bold start. See this.');
    expect(tidy('From the back cover: A girl vanishes. ([source][1])\n\n[1]: https://a.b')).toBe('A girl vanishes.');
    const long = tidy('This is a sentence of words. '.repeat(60)); expect(long.length).toBeLessThanOrEqual(700); expect(long.endsWith('.')).toBe(true);
  });
  it('averages star counts', () => { const a = { text: '', stars: [1, 0, 0, 0, 3] }; expect(count(a)).toBe(4); expect(average(a)).toBe(4); expect(average({ text: '', stars: [] })).toBe(0); });
  it('never asks for books that are not on Open Library', () => { expect(known({ id: 'own-1', t: 'x', a: 'y', y: 0, c: 0, p: 0, g: [], th: [] })).toMatchObject({ text: '' }); });
  it('keeps a review through a backup and drops an emptied one', () => {
    const s = writeNote(rateBook(reader(), circe, 'loved'), circe.id, ' So good ');
    expect(fromBackup(toBackup(s))!.notes).toEqual({ [circe.id]: 'So good' }); expect(writeNote(s, circe.id, ' ').notes).toEqual({});
    const old = JSON.parse(toBackup(reader())); delete old.notes; expect(revive(old.state ?? old)?.notes).toEqual({});
  });
});
