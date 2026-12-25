"""Fetch descriptions and reader ratings from Open Library for every book in the catalogue.
usage: fetch_about.py OUT.json   (asks for 40 books at a time, one request a second; run again to fill gaps)"""
import json,sys,time,os,urllib.parse,urllib.request
out=sys.argv[1];done=json.load(open(out)) if os.path.exists(out) else {}
need=[b['id'] for b in json.load(open('src/data/catalogue.json'))['books'] if b['id'].startswith('OL') and b['id'] not in done]
def load(url):
    err=None
    for a in range(4):
        try:
            time.sleep(1)
            with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'reading-app-build'}),timeout=60) as r: return json.load(r)
        except Exception as e: err=e;time.sleep(2+a*2)
    print('fail',url[:80],err);return None
for k in range(0,len(need),40):
    c=need[k:k+40];keys=['/works/'+i for i in c]
    w=load('https://openlibrary.org/api/get_many?'+urllib.parse.urlencode({'keys':json.dumps(keys)}))
    q=load('https://openlibrary.org/search.json?'+urllib.parse.urlencode({'q':'key:('+' OR '.join(keys)+')','limit':40,'fields':'key,ratings_average,ratings_count,'+','.join(f'ratings_count_{n}' for n in range(1,6))}))
    if not w or not q: continue
    r={d['key'][7:]:d for d in q['docs']}
    for i in c:
        x=w['result'].get('/works/'+i,{}).get('description') or '';d=r.get(i,{})
        done[i]={'about':x.get('value','') if isinstance(x,dict) else x,'avg':d.get('ratings_average') or 0,'stars':[d.get(f'ratings_count_{n}') or 0 for n in range(1,6)]}
    json.dump(done,open(out,'w'),ensure_ascii=False)
print(len(need),len(done),sum(1 for v in done.values() if v['about']),sum(1 for v in done.values() if sum(v['stars'])))
