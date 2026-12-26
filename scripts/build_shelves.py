"""Build src/data/shelves.txt, the long list that search reads without a connection.

Usage: python3 scripts/build_shelves.py WORKS.tsv AUTHORS.tsv RATINGS.txt.gz READING_LOG.txt.gz EDITIONS.tsv
Inputs come from Open Library's monthly data dumps (https://openlibrary.org/developers/dumps): the ratings and reading-log
files as they are, works.tsv as "OL..W<tab>json" and authors.tsv as "OL..A<tab>name", both cut down to books somebody shelved.
editions.tsv holds what the editions dump says of each work: "OL..W<tab>earliest year<tab>middling page count<tab>a cover".
Keeps every book that at least BOOK readers shelved, plus those of the most shelved authors down to TAIL readers.
"""
import collections, gzip, json, re, sys, unicodedata

BOOK, TAIL, AUTHORS = 20, 3, 1500
works, authors, ratings, log, editions = sys.argv[1:]
stars, shelved = collections.defaultdict(lambda: [0] * 5), collections.Counter()
for l in gzip.open(ratings, 'rt'):
    p = l.split('\t'); n = int(p[2])
    if 1 <= n <= 5: stars[p[0][7:]][n - 1] += 1
for l in gzip.open(log, 'rt'): shelved[l.split('\t', 1)[0][7:]] += 1
names = dict(l.rstrip('\n').split('\t', 1) for l in open(authors, newline='\n') if '\t' in l)
made = {p[0]: p[1:] for p in (l.rstrip('\n').split('\t') for l in open(editions))}
clean = lambda s: re.sub(r'\s+', ' ', s).strip()
fold = lambda s: re.sub(r'[^\w]+', ' ', ''.join(c for c in unicodedata.normalize('NFKD', s) if not unicodedata.combining(c)).lower()).strip()
SKIP = re.compile(r'(?i)\b(study guide|sparknotes|cliffsnotes|summary (of|&)|box(ed)? set|collection set|books? set|sticker|colou?ring book|calendar|\d+ books? collection|notebook|workbook for)\b')

rows, fame = [], collections.Counter()
for l in open(works):
    i, j = l.split('\t', 1)
    pop = shelved[i] + 2 * sum(stars[i]) if i in stars else shelved[i]
    if pop < TAIL: continue
    d = json.loads(j); who = [(a.get('author') or {}) for a in d.get('authors') or [] if isinstance(a, dict)]
    key = next((k[9:] for k in (w.get('key', '') if isinstance(w, dict) else w for w in who) if k[9:] in names), None)
    title = clean(d.get('title') or '')
    if not key or not title or len(title) > 160 or SKIP.search(title): continue
    year = re.search(r'\b(1[0-9]{3}|20[0-3]\d)\b', str(d.get('first_publish_date') or ''))
    cover = next((c for c in d.get('covers') or [] if isinstance(c, int) and c > 0), 0)
    first, pages, spare = made.get(i, ['', '', ''])
    # The earliest year on record, as many works carry none of their own
    y = min([int(x) for x in (year[1] if year else '', first) if x] or [0])
    fame[key] += pop
    rows.append((pop, i[2:-1], title, clean(names[key]), y, cover or spare, key, pages))
big = {k for k, _ in fame.most_common(AUTHORS)}
rows = sorted((r for r in rows if r[0] >= BOOK or r[6] in big), key=lambda r: -r[0])
seen, out = set(), []
for pop, i, t, a, y, c, _, n in rows:
    k = (fold(t), fold(a))
    if k in seen: continue
    seen.add(k); s = stars.get('OL' + i + 'W')
    out.append('\t'.join([i, t, a, str(y or ''), str(c or ''), ','.join(map(str, s)) if s and sum(s) else '', n]).rstrip('\t'))
open('src/data/shelves.txt', 'w').write('\n'.join(out) + '\n')
print(len(rows), 'kept,', len(out), 'without repeats;', sum(1 for o in out if (o + '\t' * 6).split('\t')[3]), 'with a year;', sum(1 for o in out if o.count('\t') > 4 and o.split('\t')[5]), 'rated')
