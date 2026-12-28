"""Pack the most used covers from the big sheets into small ones of ten, for preview builds. A screen of covers then loads about ten times less.

Usage: python3 scripts/build_small_covers.py SHEETS_FOLDER OUT_FOLDER
OUT_FOLDER gets N.avif and order.json, the cover numbers in the order they're packed. Books that are seen together are packed together.
"""
import json, os, sys
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from PIL import Image

COLS, ROWS, W, H, MOST = 5, 2, 180, 270, 1600  # an artifact holds 512 files at most
src, out = sys.argv[1:3]
where = json.load(open(f'{src}/map.json')); at = where['at']


@lru_cache(12)
def sheet(n): return Image.open(f'{src}/{n}.webp').convert('RGB')


def pack(job):
    n, ids = job
    im = Image.new('RGB', (COLS * W, ROWS * H), '#4a2380')
    for i, c in enumerate(ids):
        s, k = at[str(c)]; big = sheet(s); w, h = big.width // where['cols'], big.height // where['rows']
        x, y = k % where['cols'] * w, k // where['cols'] * h
        im.paste(big.crop((x, y, x + w, y + h)).resize((W, H), Image.LANCZOS), (i % COLS * W, i // COLS * H))
    im.save(f'{out}/{n}.avif', quality=45, speed=5)


if __name__ == '__main__':
    os.makedirs(out, exist_ok=True)
    cat = json.load(open('src/data/catalogue.json')); books = {b['id']: b['c'] for b in cat['books']}; lists = json.load(open('src/data/lists.json'))
    ids = [i for col in cat['wall'] for i in col] + [x['id'] for x in lists['buzz']] + [x['id'] for v in lists['best'].values() for x in v['rows']] + [i for g in cat['ranks'].values() for i in g]
    first = [books.get(i, 0) for i in ids]
    order = [c for c in dict.fromkeys(first + [int(c) for c in sorted(at, key=lambda c: at[c])]) if c and str(c) in at][:MOST]
    n = COLS * ROWS; jobs = [(k // n, order[k:k + n]) for k in range(0, len(order), n)]
    with ProcessPoolExecutor() as p: list(p.map(pack, jobs, chunksize=8))
    json.dump(order, open(f'{out}/order.json', 'w'), separators=(',', ':'))
    print(len(order), 'covers in', len(jobs), 'sheets')
