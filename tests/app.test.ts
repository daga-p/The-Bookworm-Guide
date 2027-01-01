import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fromBackup, toBackup } from '../src/lib/backup';
import { bookByIsbn, bookByTitle, isbn13, isbnCore, loadEditions } from '../src/lib/editions';
import { bring, decode, lookUp, onShelf, parseCsv, plain, readFile, unknown } from '../src/lib/import';
import { average, count, known, outline } from '../src/lib/about';
import thisWeek from '../feed/week.json';
import { authorsNamed, booksBy, fill, join, readLine, searchShelves } from '../src/lib/shelves';
import { BOOKS, GENRES, LISTS, TOP, catalogueBook, findSame, isBuiltIn, isNew, isOut, searchCatalogue, seriesOf } from '../src/lib/catalogue';
import { readFeed, refreshFeed } from '../src/lib/feed';
import { choose, follow, judge, likeness, mix, placesOf, shuffle, ranked, tasteOf, unreadTop, varied } from '../src/lib/recommend';
import { messages, plan, reminderBook } from '../src/lib/reminders';
import { COUNTRIES, isCountry, readShops, refreshShops, shopLink, shopsIn } from '../src/lib/shops';
import { hasYears, isYearly, loadYearly, yearsOf } from '../src/lib/yearly';
import { allow, finishCurrent, fresh, isOff, putBack, refuse, logDay, rateBook, revive, setPage, setTotal, startBook, turnDown, wantBook, week } from '../src/lib/store';
import type { State } from '../src/lib/types';
import shopFile from '../feed/shops.json';

const book = (t: string, a: string) => findSame(t, a)!;
const circe = book('Circe', 'Madeline Miller'), piranesi = book('Piranesi', 'Susanna Clarke');
const reader = (x: Partial<State> = {}): State => ({ ...fresh(), genres: ['fantasy', 'literary', 'sf'], ...x });
const smut = catalogueBook(TOP.smut[0])!;

describe('catalogue', () => {
  it('has 100 known, different books in all 17 lists, and 200 in Classics', () => {
    expect(GENRES).toHaveLength(17);
    for (const g of GENRES) { expect(new Set(TOP[g.id]).size).toBe(g.id === 'classics' ? 200 : 100); expect(TOP[g.id].every(catalogueBook)).toBe(true); }
  });
  it('has every book named in the weekly lists', () => {
    for (const r of [...LISTS.buzz, ...LISTS.popular, ...Object.values(LISTS.best).flatMap((b) => b.rows)]) expect(catalogueBook(r.id), r.id).toBeTruthy();
    for (const c of Object.keys(COUNTRIES)) expect(LISTS.best[c as 'uk'].rows.length).toBeGreaterThanOrEqual(15);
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

describe('the five matches', () => {
  const hail = book('Project Hail Mary', 'Andy Weir'), gone = book('Gone Girl', 'Gillian Flynn');
  const inTop = new Set(Object.values(TOP).flat()), next = (s: State, five = mix(s)) => five.map((p) => p.book.id);
  it('are two from taste, two new bestsellers and one buzzing, and say which', () => {
    for (const country of Object.keys(COUNTRIES) as State['country'][]) for (const genres of [['crime', 'romance'], ['fantasy', 'sf'], ['literary', 'historical']] as State['genres'][]) {
      const five = mix(reader({ genres, country })), n = (f: string) => five.filter((p) => p.from === f).length;
      expect(five).toHaveLength(5); expect(new Set(five.map((p) => p.book.a)).size).toBe(5); expect([n('best') <= 2, n('buzz') <= 1, n('taste') >= 2]).toEqual([true, true, true]);
      for (const p of five.filter((x) => x.from !== 'taste')) {
        const rows = p.from === 'best' ? LISTS.best[country].rows : LISTS.buzz;
        expect(rows.some((r) => r.id === p.book.id)).toBe(true); expect(isNew(p.book), p.book.t).toBe(true); expect(p.why).toMatch(p.from === 'best' ? /bestseller in/ : /^Buzzing/); expect(p.book.g.some((g) => genres.includes(g))).toBe(true);
      }
    }
    for (const country of ['uk', 'us', 'de'] as const) expect(mix(reader({ genres: ['crime', 'literary'], country })).map((p) => p.from)).toEqual(['taste', 'best', 'buzz', 'taste', 'best']);
  });
  it('offer no book before it is out, and no later book in a series to someone who has not got that far', () => {
    const seven = book('A Court of Forgotten Melody', 'Sarah J. Maas'); expect(seriesOf(seven)).toEqual(['A Court of Thorns and Roses', 7]);
    expect(isOut(seven, Date.parse('2027-01-11'))).toBe(false); expect(isOut(seven, Date.parse('2027-01-13'))).toBe(true);
    expect(ranked(rateBook(reader({ genres: ['romantasy'] }), book('A Court of Thorns and Roses', 'Sarah J. Maas'), 'loved')).some((p) => p.book.id === seven.id)).toBe(false);
  });
  it('hold fewer new books for a reader who keeps turning them down, and more again when they save some', () => {
    let s = reader({ genres: ['crime', 'literary'] }); const fresh = () => mix(s).filter((p) => p.from !== 'taste').map((p) => p.book); expect(fresh()).toHaveLength(3);
    const first = fresh(); s = turnDown(s, first[0], 'new'); expect(fresh()).toHaveLength(2); expect(s.avoid.genres).toEqual([]);
    for (let i = 0; i < 3; i++) s = refuse(s, fresh()[0]); expect(fresh()).toHaveLength(1);
    for (const b of LISTS.best.uk.rows.map((r) => catalogueBook(r.id)!).filter((b) => isNew(b) && !s.off.includes(b.id)).slice(0, 6)) s = wantBook(s, b);
    expect(placesOf(s).filter((p) => p !== 'taste')).toHaveLength(3);
  });
  it('place a new book by its note, or by what its author wrote before', () => {
    const train = book('The Midnight Train', 'Matt Haig'), library = book('The Midnight Library', 'Matt Haig'), dune = book('Dune', 'Frank Herbert');
    expect(likeness(train, library)).toBeGreaterThan(0.7); expect(likeness(train, library)).toBeGreaterThan(likeness(train, dune) + 0.4);
    const rows = BOOKS.filter((b) => b.kin); expect(rows.length).toBeGreaterThan(80); expect(rows.every((b) => b.kin!.every((k) => catalogueBook(k)))).toBe(true);
  });
  it('can turn down a book from outside the catalogue, and it still counts', () => {
    const b = { id: 'OL999999999W', t: 'Unknown', a: 'Gillian Flynn', y: 2001, c: 0, p: 0, g: [], th: [] }, s = refuse(reader(), b); expect(isOff(s, b.id)).toBe(true); expect(s.own[b.id]).toEqual(b); expect(judge(s, gone).score).toBeLessThan(judge(reader(), gone).score);
  });
  it('do not fall back on Top 100 ranks for someone who has read nothing yet', () => {
    for (const g of GENRES) expect(mix(reader({ genres: [g.id] })).filter((p) => p.why.startsWith('Number ')).length, g.id).toBeLessThanOrEqual(3);
  });
  it('reach beyond the Top 100s', () => {
    expect(BOOKS.length).toBeGreaterThan(5000);
    let s = reader(); for (const b of [hail, circe, gone]) s = rateBook(s, b, 'loved');
    expect(ranked(s).slice(0, 50).filter((p) => !inTop.has(p.book.id)).length).toBeGreaterThan(10);
  });
  it('stay in place while they fit, and only the one acted on is replaced', () => {
    const s = reader(), first = mix(s), s2 = refuse(s, first[2].book), then = mix(s2, first);
    expect(next(s2, then)).not.toContain(first[2].book.id); expect(then.filter((p, i) => p.book.id === first[i].book.id).length).toBeGreaterThanOrEqual(3);
  });
  it('are all new after each shuffle, still suit the reader, and count as nothing said about them', () => {
    let s = rateBook(reader({ genres: ['fantasy', 'crime'] }), circe, 'loved'), five = mix(s); const seen = new Set(five.map((p) => p.book.id));
    for (let i = 0; i < 15; i++) {
      s = shuffle(s, five); five = mix(s, five); expect(five).toHaveLength(5);
      for (const p of five) { expect(seen.has(p.book.id), p.book.t).toBe(false); seen.add(p.book.id); }
      expect(five.filter((p) => p.book.g.some((g) => g === 'fantasy' || g === 'crime')).length).toBeGreaterThanOrEqual(3);
    }
    expect(s.off).toEqual([]); for (let i = 0; i < 30; i++) s = shuffle(s, five = mix(s, five)); expect(s.shown).toHaveLength(100); expect(five).toHaveLength(5);
  });
  it('offer a series from its first book, then the next one, and stop when it is not liked', () => {
    const vols = BOOKS.filter((b) => seriesOf(b)?.[0] === 'The Expanse').sort((a, b) => seriesOf(a)![1] - seriesOf(b)![1]), offered = (s: State) => ranked(s).map((p) => p.book.id).filter((id) => vols.some((v) => v.id === id));
    expect(vols.length).toBeGreaterThan(3); expect(offered(reader())).toEqual([vols[0].id]);
    const s = rateBook(reader(), vols[0], 'loved'); expect(offered(s)).toEqual([vols[1].id]);
    expect(mix(s)[0]).toMatchObject({ book: { id: vols[1].id }, why: `Next in the series after ${vols[0].t}` });
    expect(offered(rateBook(reader(), vols[0], 'no'))).toEqual([]);
  });
  it('say something about nearly every book', () => { expect(BOOKS.filter((b) => !b.about && !inTop.has(b.id) && !outline(b)).length).toBeLessThan(300); });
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
});

describe('bringing in a reading history', async () => {
  await loadEditions();
  const goodreads = (...rows: string[]) => ['Book Id,Title,Author,ISBN,ISBN13,My Rating,Number of Pages,Original Publication Year,Date Read,Exclusive Shelf', ...rows].join('\n');
  it('checks and converts ISBNs', () => {
    expect(isbnCore('0-306-40615-2')).toBe(30640615); expect(isbnCore('="9780306406157"')).toBe(30640615); expect(isbnCore('9780306406158')).toBeUndefined(); expect(isbnCore('')).toBeUndefined();
    expect(isbn13(30640615)).toBe('9780306406157'); expect(isbnCore(isbn13(1e9 + 123456789))).toBe(1e9 + 123456789);
  });
  it('reads Goodreads files without overwriting', () => {
    const s = rateBook(reader(), piranesi, 'loved');
    const p = readFile(s, goodreads('1,Circe,Madeline Miller,"=""1""","=""""",5,393,2018,2024/03/01,read', '2,"Small Thing (Saga, #1)",A  Writer,,,0,120,2001,,to-read', '3,Piranesi,Susanna Clarke,,,1,245,2020,,read', '4,Odd,One,,,0,,,,on-loan', '5,Emma,Jane Austen,,,0,400,1815,,did-not-finish', '6,Dune,Frank Herbert,,,0,600,1965,,currently-reading', '7,The Hobbit,J.R.R. Tolkien,,,0,300,1937,,currently-reading', '8,Circe,Madeline Miller,,,1,,,,read'))!;
    expect(p).toMatchObject({ from: 'Goodreads', already: 1, skipped: 1 }); expect(p.rows).toHaveLength(5); expect(onShelf(p, 'now')).toHaveLength(2); expect(unknown(p)).toHaveLength(1);
    const dune = book('Dune', 'Frank Herbert'), hobbit = book('The Hobbit', 'J. R. R. Tolkien'), emma = book('Emma', 'Jane Austen'), r = bring(s, p, dune.id);
    expect(r.read[circe.id]).toEqual({ r: 'loved', on: '2024-03-01' }); expect(r.read[piranesi.id].r).toBe('loved');
    expect(r.own['gr-2']).toMatchObject({ t: 'Small Thing', a: 'A Writer', p: 120 });
    expect(r.current).toBe(dune.id); expect(r.want).toEqual(['gr-2', hobbit.id]); expect(isOff(r, emma.id)).toBe(true); expect(r.read[emma.id]).toBeUndefined();
    expect(revive(JSON.parse(toBackup(r)))).toEqual(r);
    // The same file again adds nothing
    expect(readFile(r, goodreads('2,"Small Thing (Saga, #1)",A  Writer,,,0,120,2001,,to-read', '9,Small Thing,A Writer,,,0,120,2001,,read'))).toMatchObject({ rows: [], already: 1 });
  });
  it('keeps the book in hand unless the reader swaps it', () => {
    const s = startBook(reader(), circe), p = readFile(s, goodreads('6,Dune,Frank Herbert,,,0,600,1965,,currently-reading'))!, dune = book('Dune', 'Frank Herbert');
    expect(bring(s, p)).toMatchObject({ current: circe.id, want: [dune.id] }); expect(bring(s, p, dune.id)).toMatchObject({ current: dune.id, want: [circe.id] });
  });
  it('reads StoryGraph files', () => {
    const p = readFile(reader(), 'Title,Authors,Contributors,ISBN/UID,Format,Read Status,Date Added,Last Date Read,Dates Read,Read Count,Star Rating,Review\nCirce,Madeline Miller,,,digital,read,2024/01/01,2024/02/03,2024/01/05-2024/02/03,1,4.75,"Good, very"\nMade Up,"First Person, Second Person",,,paperback,to-read,2024/01/01,,,0,,\nDune,Frank Herbert,,,paperback,did-not-finish,,,,0,2.25,')!;
    expect(p.from).toBe('StoryGraph'); expect(p.rows.map((r) => [r.shelf, r.r, r.on])).toEqual([['read', 'loved', '2024-02-03'], ['want', '', ''], ['off', '', '']]); expect(p.rows[1].b.a).toBe('First Person');
  });
  it('reads Babelio files, with French headings and coded accents', () => {
    const p = readFile(reader(), '"ISBN";"Titre";"Auteur";"Editeur";"Date de publication";"Date d\'entr&eacute;e";"Statut";"Note"\n"";"L\'&eacute;tranger";"Camus Albert";"Gallimard";"";"";"Lu";"5"\n"";"Un livre inconnu";"&Eacute;lodie Personne";"";"";"";"Pense-b&ecirc;te";""\n"";"Dune";"Frank Herbert";"";"";"";"En cours";""\n"";"Emma";"Jane Austen";"";"";"";"Abandonné";""')!;
    expect(p.from).toBe('Babelio'); expect(p.rows.map((r) => r.shelf)).toEqual(['read', 'want', 'now', 'off']);
    expect(p.rows[0].b.a).toBe('Albert Camus'); expect(p.rows[0].r).toBe('loved'); expect(p.rows[1].b.a).toBe('Élodie Personne');
    expect(plain('Le C&oelig;ur &amp; l&#039;&acirc;me')).toBe("Le Cœur & l'âme"); expect(decode(new Uint8Array([0xe9, 0x74, 0xe9]).buffer)).toBe('été');
  });
  it('refuses other files', () => { expect(readFile(fresh(), 'x,y\n1,2')).toBeNull(); expect(readFile(fresh(), '')).toBeNull(); expect(readFile(fresh(), '{"v":1}')).toBeNull(); });
  it('knows translations and other titles', () => {
    for (const [t, a, is] of [['Orgullo y prejuicio', 'Jane Austen', 'Pride and Prejudice'], ['Le Petit Prince', 'Antoine de Saint-Exupéry', 'The Little Prince'], ['1984', 'George Orwell', 'Nineteen Eighty-Four'], ["Harry Potter and the Sorcerer's Stone (Harry Potter, #1)", 'J.K. Rowling', "Harry Potter and the Philosopher's Stone"], ['Das Lied des Achill', 'Madeline Miller', 'The Song of Achilles'], ['Duma i uprzedzenie', 'Austen, Jane', 'Pride and Prejudice']])
      expect(bookByTitle(t, a)?.t, t).toBe(is);
    expect(bookByIsbn('9782070612758')?.t).toBe('The Little Prince'); expect(bookByIsbn('0141439513')?.t).toBe('Pride and Prejudice');
    expect(bookByTitle('Circe', 'Someone Else')).toBeUndefined();
  });
  it('finds the book itself in every catalogue entry', () => { expect(BOOKS.filter((b) => bookByTitle(b.t, b.a)?.id !== b.id && findSame(b.t, b.a)?.id === b.id).map((b) => b.t)).toEqual([]); });
  it('looks up only the ISBNs it doesn’t know, and survives a dropped connection', async () => {
    const p = readFile(reader(), goodreads('1,Small Thing,A Writer,,="9780306406157",4,0,,,read', '2,Circe,Madeline Miller,,,5,393,2018,,read'))!, asked: string[] = []; let first = true;
    vi.stubGlobal('fetch', async (u: string) => { if (first) { first = false; throw new TypeError('dropped'); } asked.push(u); return { ok: true, json: async () => ({ docs: [{ key: '/works/OL999999999W', title: 'Small Thing', author_name: ['A Writer'], cover_i: 7, number_of_pages_median: 210, isbn: ['0306406152'] }] }) }; });
    const r = await lookUp(reader(), p, new AbortController().signal, () => {}, 0); vi.unstubAllGlobals();
    expect(asked).toHaveLength(1); expect(new URL(asked[0]).searchParams.get('q')).toBe('isbn:(9780306406157)');
    expect(r.rows[0].b).toMatchObject({ id: 'OL999999999W', t: 'Small Thing', c: 7, p: 210 }); expect(r.rows[0].r).toBe('liked'); expect(unknown(r)).toEqual([]);
  });
});

it('shop links carry the book and stay on https', () => {
  for (const c of Object.keys(COUNTRIES).filter(isCountry)) for (const s of shopsIn(c)) { const u = new URL(shopLink(s, circe)); expect(u.protocol).toBe('https:'); expect(u.href.toLowerCase()).toContain('circe'); }
});
describe('shop links from the feed', () => {
  const file = readShops(shopFile)!, uk = (x: object) => ({ ...file, date: '2099-01-01', shops: { ...file.shops, uk: [{ ...file.shops.uk[0], ...x }] } });
  const partner = { track: 'https://www.awin1.com/cread.php?awinmid=1&awinaffid=2&ued={url}', terms: 'We earn a commission.' };
  it('are valid in the file that installed apps fetch', () => { expect(file).toBeTruthy(); });
  it('wrap the shop address in the partner link', () => {
    const u = new URL(shopLink(readShops(uk(partner))!.shops.uk[0], circe)); expect(u.hostname).toBe('www.awin1.com');
    const to = new URL(u.searchParams.get('ued')!); expect(to.hostname).toBe('uk.bookshop.org'); expect(to.searchParams.get('keywords')).toBe('Circe Madeline Miller');
  });
  it('allow an Amazon tag inside the search link', () => { expect(readShops(uk({ search: 'https://www.amazon.co.uk/s?k={q}&tag=x-21', terms: 'As an Amazon Associate I earn from qualifying purchases.' }))).toBeTruthy(); });
  it('are refused when they lead anywhere unexpected or leave out the terms', () => {
    for (const x of [{ search: 'https://evil.example/?q={q}' }, { search: 'http://bookshop.org/?q={q}' }, { search: 'https://bookshop.org.evil.example/?q={q}' }, { search: 'https://{q}.example/' }, { ...partner, track: 'https://evil.example/?u={url}' }, { ...partner, track: 'https://www.awin1.com/' }, { track: partner.track }, { search: 'https://www.amazon.co.uk/s?k={q}&tag=x-21' }]) expect(readShops(uk(x)), JSON.stringify(x)).toBeNull();
    expect(readShops({ ...file, shops: { uk: file.shops.uk } })).toBeNull(); expect(readShops('<html>')).toBeNull();
  });
  it('take effect at once, survive being offline, and ignore a broken file', async () => {
    const box = new Map<string, string>(); vi.stubGlobal('localStorage', { setItem: (k: string, v: string) => box.set(k, v), getItem: (k: string) => box.get(k) ?? null });
    const reply = (x: unknown) => (async () => new Response(JSON.stringify(x))) as typeof fetch;
    await refreshShops(reply({ ...uk(partner), shops: {} })); expect(shopsIn('uk')[0].track).toBeUndefined();
    await refreshShops(reply(uk(partner))); expect(shopsIn('uk')[0].track).toBe(partner.track); expect(box.size).toBe(1);
    await refreshShops(async () => { throw new Error('offline'); }); expect(shopsIn('uk')[0].track).toBe(partner.track);
    vi.unstubAllGlobals();
  });
});
it('every book has a title and an author', () => { expect(BOOKS.filter((b) => !b.t || !b.a)).toEqual([]); });

describe('descriptions and ratings', () => {
  it('has our own description for nearly every Top 100 book', () => { expect(Object.values(TOP).flat().filter((id) => !catalogueBook(id)!.about).length).toBeLessThan(10); });
  it('averages star counts', () => { const a = { stars: [1, 0, 0, 0, 3] }; expect(count(a)).toBe(4); expect(average(a)).toBe(4); expect(average({ stars: [] })).toBe(0); });
  it('never asks for books that are not on Open Library', () => { expect(known({ id: 'own-1', t: 'x', a: 'y', y: 0, c: 0, p: 0, g: [], th: [] })).toMatchObject({ text: '' }); });
  it('has real ratings for most books', () => { expect(BOOKS.filter((b) => count({ stars: b.r ?? [] }) >= 5).length).toBeGreaterThan(900); });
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

describe('search', () => {
  const line = (n: number, t: string, a: string, r = '0,0,1,2,3') => [n, t, a, 1999, 5, r, 300].join('\t');
  const more = Array.from({ length: 120 }, (_, i) => line(900000000 + i, `Novel ${i}`, 'Prolific Writer'));
  const text = [line(990000001, 'The Long Shelf', 'J. K. Rowe'), ...more, line(990000002, 'Novel 5', 'Prolific Writer'), line(990000003, 'Writer Unknown', 'Someone Else', ''), `17930368\tAtomic Habits\tJames Clear`].join('\n') + '\n';
  beforeAll(() => fill(text, async () => {}));
  it('shows every book by an author, once each', () => { expect(searchShelves('prolific writer').books).toHaveLength(120); expect(booksBy('Prolific Writer')).toHaveLength(120); });
  it('puts the exact title first and reads initials any way', () => { expect(searchShelves('novel 7').books[0].t).toBe('Novel 7'); for (const q of ['jk rowe', 'j.k. rowe', 'J K Rowe', 'rowe']) expect(searchShelves(q).books[0]?.t, q).toBe('The Long Shelf'); });
  it('forgives one typing slip and says so', () => { const x = searchShelves('prolfic writer'); expect(x.books).toHaveLength(120); expect(x.as).toBe('prolific writer'); expect(searchShelves('qqqqzzzz').books).toEqual([]); });
  it('keeps the catalogue’s own copy of a book', () => { const x = searchShelves('atomic habits').books.filter((b) => b.t === 'Atomic Habits'); expect(x).toHaveLength(1); expect(x[0].g.length).toBeGreaterThan(0); });
  it('names the author and adds wider results without repeats', () => {
    const here = searchShelves('prolific').books; expect(authorsNamed('prolific', here)[0]).toEqual({ name: 'Prolific Writer', n: 120 });
    expect(join(here, [{ ...here[0], id: 'OL1W' }, { ...here[0], id: 'OL2W', t: 'Brand New' }]).map((b) => b.t).slice(-1)).toEqual(['Brand New']);
    expect(join(here, [{ ...here[0], id: 'OL1W' }])).toHaveLength(here.length);
  });
  it('reads year, pages and ratings', () => { expect(readLine(line(7, 'T', 'A'))).toMatchObject({ id: 'OL7W', y: 1999, p: 300, c: 5, r: [0, 0, 1, 2, 3] }); expect(readLine('8\tT\tA')).toMatchObject({ y: 0, p: 0, r: [0, 0, 0, 0, 0] }); });
});

describe('bestsellers by year', async () => {
  await loadYearly();
  const genres = GENRES.filter((g) => hasYears(g.id));
  it('has 15 different books for each genre and year, latest year first', () => {
    expect(genres).toHaveLength(16); expect(yearsOf('classics')).toEqual([]);
    for (const g of genres) {
      const years = yearsOf(g.id)!;
      expect(years.map((y) => y.year), g.name).toEqual([2026, 2025, 2024, 2023, 2022]);
      for (const y of years) { const rows = [...y.sold, ...y.big]; expect(new Set(rows.map((r) => r.book?.id)).size, `${g.name} ${y.year}`).toBe(15); expect(rows.every((r) => r.book && r.why)).toBe(true); }
    }
  });
  it('names each book once, and leaves a copy with the reader who saves one', () => {
    const all = genres.flatMap((g) => yearsOf(g.id)!.flatMap((y) => [...y.sold, ...y.big].map((r) => r.book))), extra = [...new Map(all.filter((b) => isYearly(b.id)).map((b) => [b.id, b])).values()];
    expect(extra.filter((b) => findSame(b.t, b.a)).map((b) => b.t)).toEqual([]);
    const s = wantBook(fresh(), extra[0]); expect(revive(JSON.parse(JSON.stringify(s)))!.want).toEqual([extra[0].id]);
  });
});
