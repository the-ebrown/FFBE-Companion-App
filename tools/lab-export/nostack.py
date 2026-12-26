# Team Lab: passives that count once however many copies are worn (column z1q8AIXD "permit lap" = 0), by the companion's item and passive name.
from lib import *
T=__import__('os').path.expanduser('~/workspaces/exvius-team-lab/site/games/ffbe/data/')
lap=json.load(open('lap.json'));IT=json.load(open(T+'items.json'))['rows']
G_={}
for p,t,pre in(('e',G.EQ,'MST_EQUIP_ITEM_NAME_'),('m',G.MAT,'MST_MATERIA_NAME_')):
    for k,f in t.items(): G_[p+k]=(f,G.EN.get(pre+k))
byn=collections.defaultdict(list)
for k,(f,n) in G_.items(): byn[(k[0],n)].append(k)
out={};via=collections.Counter()
for k,r in IT.items():
    if k[0] not in'em': continue
    src=k if k in G_ else None
    if not src:
        l=byn.get((k[0],r[0]),[]);src=l[0] if len(l)==1 else None
    if not src: continue
    ids=[a for a in G_[src][0].get('t42Xb3jV','').split(',') if a];bad=[a for a in ids if lap.get(a)=='0']
    if not bad: continue
    d=json.load(open(T+f'items/{k}.json'));gr=d.get('grants') or []
    for a in bad:
        i=ids.index(a);n=an(a)
        if any(g['name']==n for g in gr): via['name']+=1;out.setdefault(k,[]).append(n)
        elif len(gr)==len(ids): via['order']+=1;out.setdefault(k,[]).append(gr[i]['name'])
        else: via['missed']+=1
print(via,len(out),{k:v for k,v in list(out.items())[:4]},out.get('e302030300'),[ (k,v) for k,v in out.items() if IT[k][0]=='Astraeus Arm+'])
json.dump(out,open(T+'lab/nostack.json','w'),ensure_ascii=False,separators=(',',':'))
