"""Build src/data/catalogue.json and lists.json.

Usage: python3 scripts/build_catalogue.py top-100.json [alt-covers.json]
Inputs in data/: ol.json (Open Library details), curated.json (hand-written book notes),
extra_ol.json (details for listed books outside the Top 100s), lists.json (this week's lists),
new_notes.json (themes and similar books for new books, so that suggestions can place them).
"""
import json, os, re, sys, unicodedata

GENRES = {'Fantasy': 'fantasy', 'Crime and thrillers': 'crime', 'Romance': 'romance', 'Smut': 'smut',
          'Literary fiction': 'literary', 'Science fiction': 'sf', 'Historical fiction': 'historical', 'Horror': 'horror',
          'Memoir & biography': 'memoir', 'Classics': 'classics', 'History': 'history', 'Nature and science': 'nature', 'Humour & satire': 'funny',
          'Romantasy': 'romantasy', 'Young adult': 'ya', 'Manga & graphic novels': 'manga', 'Self-help & personal growth': 'selfhelp'}

# Theme shown to readers -> pattern matched against Open Library subjects
THEMES = {
    'Magic': r'\b(magic|wizards?|witch(es|craft)?|magicians)\b', 'Dragons': r'\bdragons?\b', 'Vampires': r'vampire', 'Faeries': r'\bfa(e|iry|iries|eries)\b',
    'Myths retold': r'mytholog|\bmyths?\b|trojan war', 'Ghosts': r'ghost|haunted', 'Detectives': r'private investigators|detective|police',
    'Murder': r'\bmurder|serial (killer|murder)', 'Missing people': r'missing (persons|children)|kidnapping|disappear', 'Spies': r'espionage|\bspies\b|intelligence service',
    'Secrets': r'\bsecre(ts|cy)\b', 'Revenge': r'revenge|vengeance', 'Survival': r'surviv', 'Dystopia': r'dystopi|totalitarian',
    'End of the world': r'apocalyp|end of the world|epidemics|plague', 'Space': r'life on other planets|space (flight|ships?|colonies)|interplanetary|astronaut|outer space',
    'Robots and AI': r'artificial intelligence|robots?\b|androids|cyborg', 'Time travel': r'time travel', 'Family': r'\bfamil(y|ies)\b|domestic fiction',
    'Sisters': r'\bsisters\b', 'Fathers and sons': r'fathers and sons', 'Mothers and daughters': r'mothers and daughters', 'Friendship': r'friendship',
    'Growing up': r'coming of age|bildungsroman|adolescen|teenage', 'School days': r'\bschools?\b|college students|universit|boarding school', 'Marriage': r'\bmarriage|married (people|women)|divorce',
    'Second chances': r'second chance', 'Enemies to lovers': r'enemies to lovers|enemies-to-lovers', 'Billionaires': r'billionaire', 'Mafia': r'\bmafia|organized crime',
    'Sport': r'\b(hockey|baseball|football|athletes|sports)\b', 'Small towns': r'small town|city and town life|village', 'Queer love': r'lgbt|gay men|lesbian|\bgays?\b|bisexual|homosexual|queer',
    'Grief': r'grief|bereavement|loss \(psych', 'Mental health': r'mental (health|illness)|depress|psychiatric', 'War': r'\bwar\b|military|soldiers', 'Second World War': r'world war,? \(?1939|holocaust|nazis?\b',
    'Royal courts': r'kings and rulers|queens?\b|courts and courtiers|princes', 'Politics': r'politic|government', 'Race': r'race relations|racism|african american|slavery',
    'Women’s lives': r'^women$|feminis|women, (fiction|biography)|women authors', 'Faith': r'religio|christian|monasteries|clergy', 'Books and writing': r'authorship|books and reading|booksellers|libraries|authors, fiction',
    'Art and music': r'\bartists?\b|painters|musicians|rock (music|groups)|\bmusic\b', 'Food': r'\bcook(s|ing|ery)|restaurants|\bfood\b', 'Travel': r'voyages|description and travel|\btravel\b',
    'Animals': r'\banimals?\b|\bdogs?\b|\bcats\b|\bbirds\b|horses', 'The wild': r'natural history|\bnature\b|forests|wilderness|\btrees\b|ocean', 'The sea': r'\bsea stories|seafaring|sailors|ship captains|shipwreck',
    'The mind': r'psycholog(y|ical aspects)|\bbrain\b|neuro|cognition', 'Physics': r'physics|cosmology|quantum|big bang', 'Evolution': r'evolution|genetics|\bgenes?\b', 'Medicine': r'physicians|medicine|\bmedical|cancer',
    'Satire': r'satir|parod', 'Habits': r'\bhabits?\b|self-management|time management', 'Happiness': r'happiness|well-being|contentment', 'Confidence': r'self-esteem|self-confidence|self-acceptance|courage',
    'Relationships': r'interpersonal|man-woman relationships|love$', 'Money': r'\bmoney\b|finance|wealth', 'Superheroes': r'superhero|supervillain'}
THEMES = {k: re.compile(v, re.I) for k, v in THEMES.items()}


def norm(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]', '', re.sub(r'^the ', '', s))


def key(title, author):
    return norm(title) + '-' + norm(re.split(r',| and | & ', author)[0].split()[-1])


def slug(title, author):
    return 'x-' + (re.sub(r'\W+', '-', f'{title} {author}'.lower()).strip('-'))


def notes(books):
    """Themes, similar books, series and release day, written by hand for books too new to have readers or library subjects.
    Each line of data/new_notes.json is "Title|Author": {"th": [themes], "kin": ["Title|Author"], "s": [series, number], "out": "YYYY-MM-DD", "y": year}."""
    every = {key(b['t'], b['a']): i for i, b in books.items()}
    for b in json.load(open('data/more.json'))['books']: every.setdefault(key(b['t'], b['a']), b['id'])
    find = lambda name: every.get(key(*name.split('|', 1)))
    for name, n in json.load(open('data/new_notes.json')).items():
        b = books.get(find(name))
        if not b: print('no such book for a note:', name); continue
        wrong = [t for t in n.get('th', []) if t not in THEMES] + [k for k in n.get('kin', []) if not find(k)]
        if wrong: print('unknown in the note for', name + ':', wrong)
        b['th'] += [t for t in n.get('th', []) if t in THEMES and t not in b['th']]
        kin = [find(k) for k in n.get('kin', []) if find(k)]
        if kin: b['kin'] = kin
        for k in ('s', 'out', 'y'):
            if k in n: b[k] = n[k]


def main():
    top = json.load(open(sys.argv[1])); alt = json.load(open(sys.argv[2])) if len(sys.argv) > 2 else {}
    ol = json.load(open('data/ol.json')); cur = json.load(open('data/curated.json')); extra = json.load(open('data/extra_ol.json')); lists = json.load(open('data/lists.json'))
    books, by_key, ranks = {}, {}, {}

    def themes(subjects):
        out = []
        for name, rx in THEMES.items():
            n = sum(1 for s in subjects if rx.search(s))
            if n: out.append((n, name))
        return [n for _, n in sorted(out, key=lambda x: -x[0])][:7]

    def put(bid, title, author, year, cover, pages, genres, subjects):
        k = key(title, author)
        if k in by_key: bid = by_key[k]
        b = books.setdefault(bid, {'id': bid, 't': title, 'a': author, 'y': year, 'c': cover, 'p': pages or 0, 'g': [], 'th': themes(subjects or [])})
        by_key[k] = bid
        b['g'] += [g for g in genres if g not in b['g']]
        return b

    for name, rows in top.items():
        g = GENRES[name.replace('&amp;', '&')]; ranks[g] = []
        for r in rows:
            d = ol.get(r.get('id') or '', {})
            c = re.search(r'id/(\d+)', r['cover']) if r.get('cover') else None
            bid = r.get('id') or slug(r['title'], r['author'])
            b = put(bid, r['title'], r['author'], r['year'], alt.get(bid, [int(c[1]) if c else 0])[0], d.get('number_of_pages_median'), [g], d.get('subject'))
            if r.get('dark'): b['dark'] = 1
            ranks[g].append(b['id'])

    # Books that left the lists stay in the catalogue, so readers keep their ticks
    for r in json.load(open('data/dropped.json')):
        d = ol.get(r['id'], {})
        put(r['id'], r['title'], r['author'], r['year'], alt.get(r['id'], [r['c']])[0], d.get('number_of_pages_median'), r['g'], d.get('subject'))

    def outside(title, author, genres):
        if key(title, author) in by_key: return books[by_key[key(title, author)]]
        d = extra.get(title + '|' + author) or extra.get(title) or {}
        return put(d.get('key', '').split('/')[-1] or slug(title, author), title, author, d.get('first_publish_year') or 0, d.get('cover_i') or 0, d.get('number_of_pages_median'), genres, d.get('subject'))

    ids = {}
    for c in cur['books']:
        b = outside(c['title'], c['author'], c['genres']); ids[c['id']] = b['id']
        b['g'] += [g for g in c['genres'] if g not in b['g']]
        b.update(p=c['pages'], m=c['mood'], tone=c['tone'], skip=c['not'], about=c['blurb'])
    for c in cur['books']:
        if c['like']: books[ids[c['id']]]['like'] = [ids[x] for x in c['like']]

    row = lambda r: {'id': outside(r[0], r[1], r[2].split())['id'], 'why': r[3]}
    out = {'week': lists['week'], 'buzz': [row(r) for r in lists['buzz']],
           'best': {k: {'source': v['source'], 'top': v['top'], 'ranked': v['ranked'], 'rows': [row(r) for r in v['rows']]} for k, v in lists['best'].items()}}
    # App versions up to build 3 show one "popular" list for every country, so they get the UK and US charts in turn
    charts = [lists['best'][c]['rows'][:lists['best'][c]['top']] for c in ('uk', 'us')]
    both = [row(r[:3] + [''])['id'] for pair in zip(*charts) for r in pair]
    out['popular'] = [{'id': i, 'why': ''} for i in dict.fromkeys(both)][:20]
    # A book that moves here from the wider list keeps the genres it had there
    for r in json.load(open('data/more.json'))['books']:
        if r['id'] in books: b = books[r['id']]; b['g'] += [g for g in r['g'] if g not in b['g']]
    # Covers found by hand, for books whose own record has none or a wrong one
    for i, c in json.load(open('data/covers.json')).items():
        if i in books: books[i]['c'] = c
    for i, stars in json.load(open('data/ratings.json')).items():
        if i in books: books[i]['r'] = stars
    by_title = {b['t']: b for b in reversed(books.values())}; by_title.update({b['t'] + ' by ' + b['a']: b for b in books.values()})
    for line in open('data/about_own.txt'):
        t, text = line.rstrip('\n').split('|', 1)
        if t not in by_title: print('no such book:', t); continue
        by_title[t]['about'] = text
    notes(books)
    dump = lambda o, f: open(f, 'w').write(json.dumps(o, ensure_ascii=False, separators=(',', ':')).replace('},{"id"', '},\n{"id"') + '\n')
    dump({'books': list(books.values()), 'ranks': ranks, 'wall': [[ids[x] for x in c] for c in cur['wall']],
          'authors': [{'name': a[0], 'g': a[1], 'b': ids.get(a[2]) or by_title[a[2]]['id']} for a in cur['authors'] if a[2] in ids or a[2] in by_title]}, 'src/data/catalogue.json')
    dump(out, 'src/data/lists.json')
    # What installed apps fetch: the lists, plus every book on them that an older app may not know
    ranked = {i for l in ranks.values() for i in l}; on = {r['id'] for l in [out['buzz'], out['popular'], *(v['rows'] for v in out['best'].values())] for r in l}
    os.makedirs('feed', exist_ok=True); dump({'format': 1, **out, 'books': [b for i, b in books.items() if i in on and i not in ranked]}, 'feed/week.json')
    print(len(books), 'books;', sum(1 for b in books.values() if b['p']), 'with pages;', sum(1 for b in books.values() if b['th']), 'with themes')


if __name__ == '__main__': main()
