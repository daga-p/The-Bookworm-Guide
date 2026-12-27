"""Build src/data/links.json: for each catalogue book, the books that belong with it.

Usage: python3 scripts/build_links.py CACHE_FOLDER [--folds OUT_FOLDER]
Run it after build_catalogue.py and build_more.py, so that new books get their links.

Two sources, blended:
- Readers: books that turn up together on people's public Open Library lists (monthly public dump).
- Subjects: how much the library subjects of two books overlap, with rare subjects counting most.

Only book-to-book strengths are written. No reader, list or list name leaves the cache folder.
--folds also writes what scripts/score_engine.ts needs to test the engine on readers it has not seen.
"""
import collections, gzip, json, math, os, re, sys, urllib.request

DUMP = 'https://openlibrary.org/data/ol_dump_%s_latest.txt.gz'
KEEP = 24          # links kept per book
MAX_LIST = 200     # longer lists are bulk imports or library stock, not one person's taste
SHRINK = 4         # how many shared readers it takes before a pair is half trusted
READERS = 0.65     # share of the blend that comes from readers
# Copies of the same published list say what critics agree on, not what a reader likes
COPIED = re.compile(r'\b1001\b|\btop \d+|\b\d+ (best|greatest|books)|best (books|novels)|award|prize|banned|recommended|curriculum|syllab|grade|requested|verified|librar|catalog|collection', re.I)


def dump(cache, name):
    path = os.path.join(cache, name + '.gz')
    if not os.path.exists(path):
        os.makedirs(cache, exist_ok=True)
        print('downloading', name)
        urllib.request.urlretrieve(DUMP % name, path + '.part'); os.rename(path + '.part', path)
    return gzip.open(path, 'rt', encoding='utf-8')


def readers(cache, ids):
    """One set of catalogue books per person, from their lists"""
    work = {}
    for name in ('ratings', 'reading-log'):
        with dump(cache, name) as f:
            for line in f:
                w, e, _ = line.split('\t', 2)
                if e[0] == '/' and w[7:] in ids: work[e] = w[7:]
    people = collections.defaultdict(dict)
    with dump(cache, 'lists') as f:
        for line in f:
            if '"seeds"' not in line: continue
            d = json.loads(line.rstrip('\n').split('\t')[-1])
            seeds = {s.get('key', '') if isinstance(s, dict) else str(s) for s in d.get('seeds') or []}
            if not 2 <= len(seeds) <= MAX_LIST or COPIED.search(d.get('name') or '') or not d['key'].startswith('/people/'): continue
            for s in seeds:
                b = s[7:] if s.startswith('/works/') else work.get(s)
                if b in ids: people[d['key'].split('/')[2]][b] = 1
    # Sorted by contents, so nothing about who they are is left
    return sorted(sorted(p) for p in people.values() if len(p) >= 2)


def together(people):
    """Cosine of shared readers, held back for pairs few people have in common. Long shelves count less per pair."""
    n, pair = collections.Counter(), collections.defaultdict(lambda: [0.0, 0])
    for p in people:
        w = 1 / math.log2(1 + len(p))
        for i, a in enumerate(p):
            n[a] += w
            for b in p[i + 1:]: x = pair[a, b]; x[0] += w; x[1] += 1
    return {k: v / math.sqrt(n[k[0]] * n[k[1]]) * c / (c + SHRINK) for k, (v, c) in pair.items()}


def alike(books, subjects):
    """Cosine over subjects, weighted by rarity"""
    has = {b: {re.sub(r'[^a-z0-9 ]', '', s.lower()).replace(' fiction', '').strip() for s in subjects.get(b, [])} - {''} for b in books}
    df = collections.Counter(t for s in has.values() for t in s)
    N = len(books); idf = {t: math.log(N / c) for t, c in df.items() if 2 <= c <= N * 0.2}
    size = {b: math.sqrt(sum(idf[t] ** 2 for t in s if t in idf)) + 6 for b, s in has.items()}
    where = collections.defaultdict(list)
    for b, s in has.items():
        for t in s:
            if t in idf: where[t].append(b)
    out = collections.Counter()
    for t, bs in where.items():
        for i, a in enumerate(bs):
            for b in bs[i + 1:]: out[(a, b) if a < b else (b, a)] += idf[t] ** 2
    return {k: v / size[k[0]] / size[k[1]] for k, v in out.items()}


def blend(books, read, subj, share=READERS):
    """Both on a 0 to 1 scale, then the strongest KEEP per book"""
    def scale(d):
        top = sorted(d.values())[int(len(d) * 0.995)] if d else 1
        return {k: min(1, v / top) for k, v in d.items()}
    r, s, near = scale(read), scale(subj), collections.defaultdict(list)
    for k in r.keys() | s.keys():
        v = share * r.get(k, 0) + (1 - share) * s.get(k, 0)
        if v >= 0.03: near[k[0]].append((v, k[1])); near[k[1]].append((v, k[0]))
    at = {b: i for i, b in enumerate(books)}
    return {b: [[at[x], round(v * 100)] for v, x in sorted(near[b], key=lambda x: (-x[0], x[1]))[:KEEP]] for b in books if near[b]}


def main():
    cache = sys.argv[1]
    books = [b['id'] for b in json.load(open('src/data/catalogue.json'))['books']]
    more = {b['id'] for b in json.load(open('src/data/more.json'))['books']}
    ol, extra = json.load(open('data/ol.json')), json.load(open('data/extra_ol.json'))
    subjects = {k: v.get('subject') or [] for k, v in ol.items()} | {d['key'].split('/')[-1]: d['subject'] for d in extra.values() if d and d.get('subject')}
    subjects |= {b['id']: b['sub'] for b in json.load(open('data/more.json'))['books'] if b['id'] in more}
    books += sorted(more)
    people, subj = readers(cache, set(books)), alike(books, subjects)
    links = blend(books, together(people), subj)
    # Books by position in this list, so the file stays small
    json.dump({'ids': books, 'near': links}, open('src/data/links.json', 'w'), separators=(',', ':'))
    print(len(people), 'readers;', len(links), 'of', len(books), 'books linked;', os.path.getsize('src/data/links.json') // 1024, 'KB')
    if '--folds' in sys.argv:
        out = sys.argv[sys.argv.index('--folds') + 1]; os.makedirs(out, exist_ok=True)
        for f in range(5):
            train = [p for i, p in enumerate(people) if i % 5 != f]
            json.dump({'ids': books, 'near': blend(books, together(train), subj), 'subjectsOnly': blend(books, {}, subj, 0.0), 'readersOnly': blend(books, together(train), {}, 1.0),
                       'test': [p for i, p in enumerate(people) if i % 5 == f and len(p) >= 4]}, open(f'{out}/fold{f}.json', 'w'))
        print('test readers per fold:', [len(json.load(open(f'{out}/fold{f}.json'))['test']) for f in range(5)])


if __name__ == '__main__': main()
