"""Pack downloaded covers into picture sheets, for preview builds that can't load pictures from Open Library.

Usage: python3 scripts/build_cover_sheets.py COVER_FOLDER OUT_FOLDER [--add | --more]
--add keeps the sheets already in OUT_FOLDER and adds the built-in books' covers that they lack.
--more keeps the sheets already in OUT_FOLDER and adds, in a smaller size, the covers of books from src/data/more.json and yearly.json.
Packs every cover the folder has for the built-in books, then for the most read books in search.
"""
import json, os, sys
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageOps

COLS, ROWS, W, H = 5, 4, 300, 450
src, out = sys.argv[1:3]
MORE, ADD = '--more' in sys.argv, '--add' in sys.argv
if MORE: W, H = 180, 270


def sheet(job):
    n, ids = job
    im = Image.new('RGB', (COLS * W, ROWS * H), '#4a2380')
    for i, c in enumerate(ids): im.paste(ImageOps.fit(Image.open(f'{src}/{c}.jpg').convert('RGB'), (W, H), Image.LANCZOS), (i % COLS * W, i // COLS * H))
    im.save(f'{out}/{n}.webp', quality=74, method=4)


if __name__ == '__main__':
    os.makedirs(out, exist_ok=True)
    cat = json.load(open('src/data/catalogue.json')); books = {b['id']: b for b in cat['books']}
    order = [i for col in cat['wall'] for i in col] + [i for g in cat['ranks'].values() for i in g] + list(books)
    def good(c):
        try: im = Image.open(f'{src}/{c}.jpg'); im.load(); return im.width > 60 and im.height > 80
        except Exception: return False
    found = [int(l.split('\t')[4] or 0) for l in open('src/data/shelves.txt').read().split('\n')[:3000] if l.count('\t') > 3]
    wanted = [books[i]['c'] for i in order]
    at = {}
    if MORE or ADD: at = json.load(open(f'{out}/map.json'))['at']
    if MORE: wanted = [b['c'] for f in ('more', 'yearly') for b in json.load(open(f'src/data/{f}.json'))['books']]
    first = 1 + max((v[0] for v in at.values()), default=-1)
    ids = [c for c in dict.fromkeys(wanted) if c and str(c) not in at and good(c)]
    n = COLS * ROWS; jobs = [(first + k // n, ids[k:k + n]) for k in range(0, len(ids), n)]
    with ProcessPoolExecutor() as p: list(p.map(sheet, jobs))
    json.dump({'cols': COLS, 'rows': ROWS, 'at': at | {str(c): [first + i // n, i % n] for i, c in enumerate(ids)}}, open(f'{out}/map.json', 'w'), separators=(',', ':'))
    print(len(ids), 'covers in', len(jobs), 'sheets')
