"""Shows or fills in the draft App Store page from store/. usage: store_page.py look|fill|screenshots

screenshots only replaces the screenshots, with the ones store_shots.js has made.
It never submits anything to Apple and leaves these for a person: content rights, trader status, privacy answers,
the reviewer's contact details, copyright, price, countries and the build. It says if a reviewer contact exists
but never prints it, because the logs of this repository are public."""
import hashlib, json, os, pathlib, sys, time, urllib.error, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent / 'store'
API = os.environ.get('ASC_API', 'https://api.appstoreconnect.apple.com')
BUNDLE = 'app.bookwormguide'
OPEN = {'PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY'}
LIMITS = {'name': 30, 'subtitle': 30, 'promotionalText': 170, 'description': 4000}


def token():
    if 'ASC_API' in os.environ: return 'test'
    import jwt
    now = int(time.time())
    return jwt.encode({'iss': os.environ['ISSUER'], 'iat': now, 'exp': now + 900, 'aud': 'appstoreconnect-v1'}, os.environ['P8'], algorithm='ES256', headers={'kid': os.environ['KEY_ID']})


def call(method, path, body=None):
    r = urllib.request.Request(API + path, method=method, data=None if body is None else json.dumps(body).encode(), headers={'Authorization': 'Bearer ' + token(), 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(r, timeout=60) as a: text = a.read()
    except urllib.error.HTTPError as e:
        try: why = '; '.join(f"{x.get('code')}: {x.get('detail') or x.get('title')}" for x in json.loads(e.read())['errors'])
        except Exception: why = 'no reason given'
        sys.exit(f'Apple refused {method} {path} ({e.code}). {why}')
    return json.loads(text) if text else {}


def change(kind, id, attributes=None, relationships=None):
    d = {'type': kind, 'id': id}
    if attributes: d['attributes'] = attributes
    if relationships: d['relationships'] = relationships
    return call('PATCH', f'/v1/{kind}/{id}', {'data': d})


def create(kind, attributes, relation, to):
    return call('POST', f'/v1/{kind}', {'data': {'type': kind, 'attributes': attributes, 'relationships': {relation: {'data': {'type': to[0], 'id': to[1]}}}}})['data']


def check(page):
    for part in (page['info'], page['version']):
        for k, v in part.items():
            if len(v) > LIMITS.get(k, 9999): sys.exit(f'{k} is too long: {len(v)}')
    if len(page['version']['keywords'].encode()) > 100: sys.exit('The keywords are over 100 bytes')
    if len(page['reviewNotes'].encode()) > 4000: sys.exit('The review notes are over 4000 bytes')


def only(rows, what, state):
    """The one draft that can still be edited. Stops if there isn't exactly one."""
    found = [x for x in rows if x['attributes'].get(state) in OPEN]
    if len(found) != 1: sys.exit(f"Expected one {what} that can be edited, found {len(found)}: {[x['attributes'].get(state) for x in rows]}")
    return found[0]


def show(title, now):
    print(f'\n{title}')
    for k, v in now.items(): print(f'  {k}: {json.dumps(v, ensure_ascii=False)}')


def upload(sets, words, kind, files):
    old = next((s for s in sets if s['attributes']['screenshotDisplayType'] == kind), None) or create('appScreenshotSets', {'screenshotDisplayType': kind}, 'appStoreVersionLocalization', ('appStoreVersionLocalizations', words))
    there = call('GET', f"/v1/appScreenshotSets/{old['id']}/appScreenshots")['data']
    sums = [hashlib.md5(f.read_bytes()).hexdigest() for f in files]
    if [x['attributes'].get('sourceFileChecksum') for x in there] == sums: return print(f'{kind}: already up to date')
    for x in there: call('DELETE', f"/v1/appScreenshots/{x['id']}")
    ids = []
    for f, md5 in zip(files, sums):
        data = f.read_bytes()
        x = create('appScreenshots', {'fileName': f.name, 'fileSize': len(data)}, 'appScreenshotSet', ('appScreenshotSets', old['id']))
        for o in x['attributes']['uploadOperations']:
            part = data[o['offset']:o['offset'] + o['length']]
            urllib.request.urlopen(urllib.request.Request(o['url'], method=o['method'], data=part, headers={h['name']: h['value'] for h in o['requestHeaders']}), timeout=120).read()
        change('appScreenshots', x['id'], {'uploaded': True, 'sourceFileChecksum': md5}); ids.append(x['id'])
    for _ in range(40):
        states = [(call('GET', f'/v1/appScreenshots/{i}')['data']['attributes'].get('assetDeliveryState') or {}).get('state') for i in ids]
        if 'FAILED' in states: sys.exit(f'{kind}: Apple could not use a screenshot: {states}')
        if all(s == 'COMPLETE' for s in states): return print(f'{kind}: {len(ids)} screenshots uploaded')
        time.sleep(3)
    print(f'{kind}: uploaded, but Apple is still processing them: {states}')


def main(mode):
    page = json.loads((ROOT / 'page.json').read_text()); check(page)
    app = [a for a in call('GET', f'/v1/apps?filter[bundleId]={BUNDLE}')['data'] if a['attributes']['bundleId'] == BUNDLE][0]
    lang = app['attributes']['primaryLocale']
    infos = call('GET', f"/v1/apps/{app['id']}/appInfos")['data']
    versions = call('GET', f"/v1/apps/{app['id']}/appStoreVersions?filter[platform]=IOS")['data']
    if mode == 'look' and not any(v['attributes'].get('appVersionState') in OPEN for v in versions):
        # Normal while Apple has the app in review, and once it's live
        for v in versions: print(f"Version {v['attributes']['versionString']}: {v['attributes'].get('appVersionState')}")
        return print('No version can be edited now. Nothing was changed.')
    info = only(infos, 'app information', 'state')
    version = only(versions, 'version', 'appVersionState')
    names = next(x for x in call('GET', f"/v1/appInfos/{info['id']}/appInfoLocalizations")['data'] if x['attributes']['locale'] == lang)
    words = next(x for x in call('GET', f"/v1/appStoreVersions/{version['id']}/appStoreVersionLocalizations")['data'] if x['attributes']['locale'] == lang)
    age = call('GET', f"/v1/appInfos/{info['id']}/ageRatingDeclaration")['data']
    review = call('GET', f"/v1/appStoreVersions/{version['id']}/appStoreReviewDetail").get('data')
    sets = call('GET', f"/v1/appStoreVersionLocalizations/{words['id']}/appScreenshotSets")['data']
    print(f"Version {version['attributes']['versionString']}, {version['attributes']['appVersionState']}, language {lang}, release {version['attributes'].get('releaseType')}")
    show('Name', {k: names['attributes'].get(k) for k in page['info']})
    show('Text', {k: words['attributes'].get(k) for k in page['version']})
    show('Age rating', {k: age['attributes'].get(k) for k in page['ageRating']})
    show('Screenshots', {s['attributes']['screenshotDisplayType']: len(call('GET', f"/v1/appScreenshotSets/{s['id']}/appScreenshots")['data']) for s in sets})
    r = (review or {}).get('attributes', {})
    show('For the reviewer', {'notes': r.get('notes'), 'contact filled in': all(r.get(k) for k in ('contactFirstName', 'contactLastName', 'contactPhone', 'contactEmail'))})
    if mode == 'look': return print('\nNothing was changed.')
    if mode == 'screenshots':
        folders = sorted((ROOT / 'screenshots').glob('APP_*'))
        if not folders: sys.exit('No screenshots in store/screenshots. Run store_shots.js first')
        print()
        for folder in folders: upload(sets, words['id'], folder.name, sorted(folder.glob('*.png')))
        return print('Nothing else was changed, and nothing was submitted.')

    print('\nFilling in the draft')
    change('appInfoLocalizations', names['id'], page['info']); print('Name, subtitle and privacy address: done')
    c = page['categories']; change('appInfos', info['id'], relationships={k + 'Category': {'data': {'type': 'appCategories', 'id': c[k]}} for k in ('primary', 'secondary')}); print('Categories: done')
    change('appStoreVersionLocalizations', words['id'], page['version']); print('Description and other text: done')
    change('ageRatingDeclarations', age['id'], page['ageRating']); print('Age rating: done')
    notes = {'notes': page['reviewNotes'], 'demoAccountRequired': False}
    change('appStoreReviewDetails', review['id'], notes) if review else create('appStoreReviewDetails', notes, 'appStoreVersion', ('appStoreVersions', version['id'])); print('Note for the reviewer: done')
    print(f"Apple's rating: {call('GET', f'/v1/apps/{app['id']}/appInfos')['data'][0]['attributes'].get('appStoreAgeRating')}\nNothing was submitted.")


if __name__ == '__main__':
    if sys.argv[1:] not in (['look'], ['fill'], ['screenshots']): sys.exit(__doc__)
    main(sys.argv[1])
