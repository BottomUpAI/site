#!/usr/bin/python3
"""paint.py NAME PROMPTFILE SIZE QUALITY BACKGROUND [ref.png ...] -> raw/NAME.png, appends to log.jsonl"""
import sys, json, base64, urllib.request, os, time
name, pf, size, q, bg, *refs = sys.argv[1:]
model = os.environ.get('MODEL', 'gpt-image-2.6-sunburst')
prompt = open(pf).read().strip()
body = {"prompt": prompt, "size": size, "quality": q, "background": bg, "model": model,
        "refs": [base64.b64encode(open(r,'rb').read()).decode() for r in refs]}
os.makedirs('raw', exist_ok=True)
req = urllib.request.Request('http://127.0.0.1:8793/paint', json.dumps(body).encode(), {'Content-Type': 'application/json'})
t = time.time()
try:
    data = urllib.request.urlopen(req, timeout=300).read()
except Exception as e:
    print(name, 'FAIL', e, getattr(e,'read',lambda:b'')()[:300]); sys.exit(1)
open(f'raw/{name}.png','wb').write(data)
with open('log.jsonl','a') as f:
    f.write(json.dumps({"name": name, "model": model, "size": size, "quality": q, "background": bg, "refs": [os.path.basename(r) for r in refs], "prompt": prompt}) + "\n")
print(name, 'ok', len(data), round(time.time()-t), 's')
