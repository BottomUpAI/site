#!/usr/bin/python3
"""batch.py FILE.json : runs each item {name,prompt,size,q,bg,refs[,model]} serially via paint.py; skips existing raw/NAME.png"""
import sys, json, os, subprocess
S = open('prompts/STYLE.txt').read().strip()
for it in json.load(open(sys.argv[1])):
    n = it['name']
    if os.path.exists(f'raw/{n}.png'): continue
    pf = f'prompts/{n}.txt'; open(pf,'w').write(it['prompt'].strip() + ' ' + S)
    env = dict(os.environ); 
    if it.get('model'): env['MODEL'] = it['model']
    subprocess.run(['python3','paint.py',n,pf,it.get('size','1024x1024'),it.get('q','medium'),it.get('bg','transparent')]+[r if '/' in r else f'raw/{r}.png' for r in it.get('refs',[])], env=env)
