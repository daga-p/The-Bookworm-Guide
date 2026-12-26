"""Pack every known ISBN and other title of the catalogue's books into src/data/editions.json, so that
imported and scanned books are recognised in any edition or language without going online.

usage: build_editions.py EDITIONS
EDITIONS holds the lines of Open Library's editions dump (https://openlibrary.org/developers/dumps) that
belong to the catalogue's works. To make it, keep the lines naming one of them:
    gzip -dc ol_dump_editions_latest.txt.gz | grep -F -f work-ids.txt > EDITIONS
"""
import collections
import json
import re
import sys
import unicodedata

LANGS = {'eng', 'spa', 'fre', 'ger', 'pol'}
books = {b['id']: b for b in json.load(open('src/data/catalogue.json', encoding='utf-8'))['books']}


def fold(s):
    s = ''.join(c for c in unicodedata.normalize('NFKD', s) if not '\u0300' <= c <= '\u036f')
    s = re.sub("[’']", '', s.replace('ł', 'l').replace('Ł', 'L').lower())
    return re.sub(r'[\W_]+', ' ', s).strip()


def short(t): return re.sub(r'\s*[(:\[/].*$', '', t).strip()
def key(t): return re.sub(r'^(the|a|an) ', '', fold(short(t)))


def core(raw):
    """978 numbers as their nine digits, 979 numbers as those plus a billion. None if the check digit is wrong."""
    s = re.sub(r'[^0-9X]', '', raw.upper())
    if re.fullmatch(r'\d{9}[\dX]', s):
        return int(s[:9]) if sum((10 - i) * (10 if c == 'X' else int(c)) for i, c in enumerate(s)) % 11 == 0 else None
    if re.fullmatch(r'97[89]\d{10}', s) and sum(int(c) * (3 if i % 2 else 1) for i, c in enumerate(s)) % 10 == 0:
        return int(s[3:12]) + (10 ** 9 if s[2] == '9' else 0)
    return None


def b36(n):
    s = ''
    while True:
        n, r = divmod(n, 36)
        s = '0123456789abcdefghijklmnopqrstuvwxyz'[r] + s
        if not n: return s


isbns = collections.defaultdict(set)
titles = collections.defaultdict(collections.Counter)
shown = {}
for line in open(sys.argv[1], encoding='utf-8'):
    e = json.loads(line.split('\t', 4)[4])
    ids = [w['key'].split('/')[-1] for w in e.get('works', [])]
    ids = [i for i in ids if i in books]
    if not ids: continue
    lang = {x['key'].split('/')[-1] for x in e.get('languages', []) if isinstance(x, dict) and 'key' in x}
    if lang and not lang & LANGS: continue
    for raw in e.get('isbn_13', []) + e.get('isbn_10', []):
        n = core(str(raw))
        if n is not None: isbns[n].update(ids)
    t = short(e.get('title') or '')
    k = key(t)
    if 1 < len(k) and len(t) <= 70 and not re.search(r'\b(box|boxed|set|collection|bundle|books|trilogy|summary|study guide|coffret|lot|works|novels|werke|oeuvres|obras|dziela|livres)\b', k):
        for i in ids:
            # A translation counts at once. An odd English title needs a second edition to back it up.
            titles[i][k] += 2 if lang - {'eng'} else 1
            shown.setdefault((i, k), t)

per = collections.defaultdict(list)
for n, ids in isbns.items():
    if len(ids) == 1: per[next(iter(ids))].append(n)
surname = lambda b: (fold(re.split(r',| and | & ', b['a'])[0]).split(' ') or [''])[-1]
own = {(key(b['t']), surname(b)): i for i, b in books.items()}
owner = collections.defaultdict(collections.Counter)
for i, c in titles.items():
    for k, n in c.items(): owner[(k, surname(books[i]))][i] += n
out = {}
for i, b in books.items():
    alt = []
    for k, n in titles[i].most_common():
        who = (k, surname(b))
        if n < 2 or k == key(b['t']) or own.get(who, i) != i or k == fold(b['a']): continue
        # "Dune 2" is not Dune
        if re.fullmatch(re.escape(key(b['t'])) + r'( \w+)? \d+', k): continue
        # Two of our books share this title: only believe it when one is far ahead
        if n < 0.8 * sum(owner[who].values()): continue
        alt.append(shown[(i, k)])
    deltas, last = [], 0
    for n in sorted(per[i]): deltas.append(b36(n - last)); last = n
    if deltas or alt: out[i] = [' '.join(deltas), alt[:14]]
with open('src/data/editions.json', 'w', encoding='utf-8') as f:
    f.write('{' + ',\n'.join(json.dumps(k) + ':' + json.dumps(v, ensure_ascii=False, separators=(',', ':')) for k, v in out.items()) + '}\n')
print(len(out), 'books,', sum(map(len, per.values())), 'ISBNs,', sum(len(v[1]) for v in out.values()), 'other titles;', sum(1 for v in isbns.values() if len(v) > 1), 'ISBNs shared by two books left out')
