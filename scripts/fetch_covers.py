"""Download covers (large size) for every catalogue book into a cache directory."""
import json,sys,os,time,subprocess,concurrent.futures as f
ids=json.load(open(sys.argv[1]));out=sys.argv[2];os.makedirs(out,exist_ok=True)
def get(i):
    p=f'{out}/{i}.jpg'
    if os.path.exists(p) and os.path.getsize(p)>1500: return 1
    for a in range(int(sys.argv[3]) if len(sys.argv)>3 else 2):
        subprocess.run(['curl','-sLf','-m','25','-o',p,f'https://covers.openlibrary.org/b/id/{i}-L.jpg'],capture_output=True)
        if os.path.exists(p) and os.path.getsize(p)>1500: return 1
    if os.path.exists(p): os.remove(p)
    return 0
with f.ThreadPoolExecutor(10) as p: r=list(p.map(get,ids))
print(sum(r),'of',len(ids))
