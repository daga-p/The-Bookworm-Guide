"""Build src/data/yearly.json: what sold in each genre, year by year.

Usage: python3 scripts/build_yearly.py
Run it after build_catalogue.py and build_more.py.
data/yearly.json holds the lists: year, genre, then 15 books with title, author, group, reason and source.
  Groups: "Year-end sales", "Year so far" and "Weekly chart" come from sales charts. "Also big" books were picked by readers, critics or prize juries.
data/yearly_books.json holds the details of listed books that aren't built into the app: Open Library id, year, cover, pages, star counts, subjects.
data/yearly_about.txt holds our own descriptions for those books, one per line: title|author, a tab, the text.
A book found in neither place still shows, under its own coloured cover.
"""
import json, os

from build_catalogue import GENRES, THEMES, key, slug

# Years whose final sales charts aren't all out yet
OPEN = [2026]


def main():
    lists, facts = json.load(open('data/yearly.json')), json.load(open('data/yearly_books.json'))
    about = dict(l.rstrip('\n').split('\t') for l in open('data/yearly_about.txt', encoding='utf-8') if l.strip())
    app = [b for f in ('catalogue', 'more') for b in json.load(open(f'src/data/{f}.json'))['books']]
    by_key, by_id = {}, {b['id']: b for b in app}
    for b in app: by_key.setdefault(key(b['t'], b['a']), b['id'])
    books, years, covers = {}, {}, json.load(open('data/covers.json'))
    for year, genres in lists.items():
        years[year] = {}
        for name, rows in genres.items():
            g, out = GENRES[name], []
            for r in rows:
                d = facts.get(r['title'] + '|' + r['author'], {})
                bid = by_key.get(key(r['title'], r['author'])) or d.get('id') or slug(r['title'], r['author'])
                if bid not in by_id:
                    text = d.get('sub') or []
                    th = sorted((t for t in THEMES if any(THEMES[t].search(s) for s in text)), key=lambda t: -sum(1 for s in text if THEMES[t].search(s)))[:7]
                    b = books.setdefault(bid, {'id': bid, 't': r['title'], 'a': r['author'], 'y': d.get('y', 0), 'c': covers.get(bid, d.get('c', 0)), 'p': d.get('p', 0), 'g': [], 'th': th, 'r': d.get('r', [0] * 5)})
                    if g not in b['g']: b['g'].append(g)
                    if text := about.pop(r['title'] + '|' + r['author'], None): b['about'] = text
                if bid in (x['id'] for x in out): raise SystemExit(f'{year} {name}: {r["title"]} is listed twice')
                out.append({'id': bid, 'why': r['why'], **({'big': 1} if r['group'] == 'Also big' else {})})
            years[year][g] = out
    if about: raise SystemExit(f'data/yearly_about.txt describes books that need no description here: {list(about)}')
    with open('src/data/yearly.json', 'w', encoding='utf-8') as f:
        one = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':'))
        f.write('{"open":' + one(OPEN) + ',\n"books":[\n' + ',\n'.join(one(b) for b in books.values()) + '\n],\n"years":{\n')
        f.write(',\n'.join(f'"{y}":' + '{\n' + ',\n'.join(f'"{g}":{one(rows)}' for g, rows in gs.items()) + '\n}' for y, gs in years.items()) + '\n}}\n')
    print(sum(len(r) for gs in years.values() for r in gs.values()), 'entries;', len(books), 'books outside the rest of the app;', sum(1 for b in books.values() if b['c']), 'with a cover;', sum(1 for b in books.values() if 'about' in b), 'with a description;', os.path.getsize('src/data/yearly.json') // 1024, 'KB')


if __name__ == '__main__': main()
