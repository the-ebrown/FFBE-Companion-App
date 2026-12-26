from lib import *
import glob
L=__import__('os').path.expanduser('~/workspaces/exvius-team-lab/site/games/ffbe/data/')
ui=json.load(open(L+'units.json'));at=ui['fields'].index;by={}
norm=lambda s:re.sub(r'[^a-z0-9]','',(s or '').lower())
import re
for i,r in ui['rows'].items():
    if str(r[at('maxRarity')]).startswith('NV') and not i.startswith('eo-'): by.setdefault(norm(r[at('name')]),i)
out={};miss=[];amb=0;seen=0
for u,f in G.U.items():
    if f.get('5Mgpv8hJ') not in('1','2'): continue
    n=norm(G.UN.get('MST_UNIT_NAME_'+u,''));i=by.get(n)
    if not i: continue
    try: kit=G.unit_kit(u)
    except Exception: continue
    names=set()
    for a in kit:
        r=G.AB.get(a)
        if r and r.get('Isb1GDe2')=='4' and re.search(r'6@2[12]:',r.get('t5Q4wZ7v') or ''): names.add(an(a))
    if not names: continue
    seen+=1
    d=json.load(open(L+f'units/{i}.json'));keys=[t['key'] for t in d['trust']];have={s['name'] for s in d['skills'] if s['type']=='Passive'}
    ok=sorted(names&have)
    if ok and keys: out[i]=[ok,keys]
    else: miss.append((i,d['name'],sorted(names),len(keys)))
import os;os.makedirs(L+'lab',exist_ok=True)
json.dump(out,open(L+'lab/trust.json','w'),ensure_ascii=False,separators=(',',':'))
print(len(out),'units gated',len(miss),'unmatched',miss[:6]);print({k:v for k,v in out.items() if k in('100046807','100047707','100047107','100047007','100047207','100047507')})
