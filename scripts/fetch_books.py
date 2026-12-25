"""Fetch page counts, subjects and cover ids for the Top 100 books from Open Library."""
import json,urllib.request,urllib.parse,sys,time,concurrent.futures as f
src=json.load(open(sys.argv[1]));out=sys.argv[2]
ids=sorted({b['id'] for l in src.values() for b in l if b.get('id')})
def get(chunk):
    q=urllib.parse.urlencode({'q':'key:('+' OR '.join('/works/'+i for i in chunk)+')','fields':'key,title,number_of_pages_median,subject,cover_i,want_to_read_count,ratings_average','limit':len(chunk)})
    for a in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request('https://openlibrary.org/search.json?'+q,headers={'User-Agent':'reading-app-build'}),timeout=50) as r: return json.load(r)['docs']
        except Exception as e: err=e; time.sleep(2+a*2)
    print('fail',err); return []
ch=[ids[i:i+40] for i in range(0,len(ids),40)]
with f.ThreadPoolExecutor(3) as p: docs=[d for r in p.map(get,ch) for d in r]
json.dump({d['key'][7:]:d for d in docs},open(out,'w'));print(len(ids),len(docs))
