"""Build src/data/more.json: books outside the Top 100s and this week's lists, so that suggestions can reach further.

Usage: python3 scripts/build_more.py [years-pages.tsv]
Run it after build_catalogue.py and before build_links.py.
data/more.json holds, for each book: id, title, author, cover, genres, star counts, series and number, and library subjects.
`earlier` places books that are already in the catalogue in their series.
data/more_about.txt holds our own descriptions, one per line: id, title, text. Books without one get a line made from facts in the app.
years-pages.tsv (id, first year, pages) adds those two facts, which are then kept in data/more.json.
"""
import json, os, re, sys

from build_catalogue import THEMES, key


def main():
    src = json.load(open('data/more.json')); cat = json.load(open('src/data/catalogue.json'))['books']
    if len(sys.argv) > 1:
        facts = {}
        for line in open(sys.argv[1], encoding='utf-8'):
            f = line.rstrip('\n').split('\t')
            if len(f) > 2: facts[f[0]] = f[1:3]
        for b in src['books']:
            y, p = facts.get(b['id'], ('', ''))
            if re.fullmatch(r'-?\d+', y): b['y'] = int(y)
            if p.isdigit(): b['p'] = int(p)
        write(src, 'data/more.json')
    about = {f[0]: f[2] for f in (l.rstrip('\n').split('\t') for l in open('data/more_about.txt', encoding='utf-8')) if len(f) == 3}
    ids, books = {b['id'] for b in cat}, []
    here = {key(b['t'], b['a']): b['id'] for b in cat}
    covers = json.load(open('data/covers.json'))
    for b in src['books']:
        if b['id'] in ids or key(b['t'], b['a']) in here:
            if 's' in b: src['earlier'].setdefault(b['id'] if b['id'] in ids else here[key(b['t'], b['a'])], b['s'])
            continue
        text = b.get('sub') or []
        th = sorted((t for t in THEMES if any(THEMES[t].search(s) for s in text)), key=lambda t: -sum(1 for s in text if THEMES[t].search(s)))[:7]
        out = {'id': b['id'], 't': b['t'], 'a': b['a'], 'y': b.get('y', 0), 'c': covers.get(b['id'], b['c']), 'p': b.get('p', 0), 'g': b['g'], 'th': th, 'r': b['r']}
        if 's' in b: out['s'] = b['s']
        if b['id'] in about: out['about'] = about[b['id']]
        books.append(out)
    write({'books': books, 'earlier': {i: s for i, s in src['earlier'].items() if i in ids}}, 'src/data/more.json')
    print(len(books), 'books;', len(src['books']) - len(books), 'already in the catalogue;', sum(1 for b in books if b['y']), 'with a year;', os.path.getsize('src/data/more.json') // 1024, 'KB')


def write(d, path):
    """One book per line, so changes can be read"""
    with open(path, 'w', encoding='utf-8') as f:
        f.write('{"earlier":' + json.dumps(d['earlier'], ensure_ascii=False, separators=(',', ':')) + ',\n"books":[\n')
        f.write(',\n'.join(json.dumps(b, ensure_ascii=False, separators=(',', ':')) for b in d['books']) + '\n]}\n')


if __name__ == '__main__': main()
