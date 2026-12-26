#!/usr/bin/python3
"""paint.py NAME SIZE BACKGROUND [ref ...]: prompts/NAME.txt + STYLE -> raw/NAME[-n].png, logs log.jsonl. One call."""
import sys, json, base64, urllib.request, os, time
name, size, bg, *refs = sys.argv[1:]
P = os.path.dirname(os.path.abspath(__file__))
prompt = open(f'{P}/prompts/{name}.txt').read().strip() + ' ' + open(f'{P}/prompts/STYLE.txt').read().strip()
if bg == 'transparent': prompt += ' Isolated on a transparent background.'
body = {"prompt": prompt, "size": size, "quality": "medium", "background": bg, "model": "gpt-image-2.6-sunburst",
        "refs": [base64.b64encode(open(r, 'rb').read()).decode() for r in refs]}
req = urllib.request.Request('http://127.0.0.1:8793/paint', json.dumps(body).encode(), {'Content-Type': 'application/json'})
t = time.time()
try: data = urllib.request.urlopen(req, timeout=400).read()
except Exception as e: print(name, 'FAIL', e, getattr(e, 'read', lambda: b'')()[:300]); sys.exit(1)
out = f'{P}/raw/{name}.png'; n = 1
while os.path.exists(out): out = f'{P}/raw/{name}-{n}.png'; n += 1
open(out, 'wb').write(data)
open(f'{P}/log.jsonl', 'a').write(json.dumps({"name": os.path.basename(out), "size": size, "quality": "medium", "background": bg, "refs": [os.path.basename(r) for r in refs], "prompt": prompt}) + "\n")
print(name, 'ok', len(data), round(time.time() - t), 's')
