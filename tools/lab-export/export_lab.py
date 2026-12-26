# Exports the six units' moves, limit bursts, starting effects, gear presets and plans for the Team Lab turn planner.
import re,glob
from opt6 import *
import fin6,teams,os
from simf import an
OUT=__import__('os').path.expanduser('~/workspaces/exvius-team-lab/site/games/ffbe/data/lab/')
UID={'R&L':'100047707','Daisy':'100047107','Rhus':'100047207','Taivas':'100047507','Lasswell':'100046807','Fina':'100047007'}
def E(effs):
    o=[]
    for k,tg,sc,v in effs:
        if k=='later': o.append([k,tg,sc,[v[0]],E(fx(G.AB[v[1]]))])
        elif k=='160':
            r=FIELD[v[0]];o.append([k,tg,sc,[int(r['k6Y8ysMA'])],[[q,list(map(int,p.split(',')))] for q,p in zip(r['2kq0BpnD'].split('@'),r['Ha9G5sCS'].split('@'))]])
        else: o.append([k,tg,sc,v])
    return o
nice=lambda s:re.sub(r'\s*/\s*','; ',s).strip()
U_={}
plans_used=collections.defaultdict(set)
for f in glob.glob('six_*_*.json') if 'glob' in globals() else __import__('glob').glob('six_*_*.json'):
    for t,p in json.load(open(f))['plan'].items():
        for u,A in p.items():
            if A!='LB': plans_used[u]|={x.split('>')[0] for x in A}
for k in('core','swing'):
    for r in teams.RN:
        for m in('best','sig'):
            for t,p in teams.forrace(k,r,m).items():
                for u,s in p.items():
                    if s not in('LB','ATTACK'): plans_used[u]|=set(s.split())
for n in SIX:
    keys=dict.fromkeys([c.split('>')[0] for c in CAND[n]+fin6.DEFM[n]]+[b for a,b in RACEADD.values() if a==n]+sorted(plans_used[n]))
    mv={}
    for k in keys:
        a=NAMES[k];q=inf(a);b=body(a)
        fxs=F(a);d=dict(n=an(a).replace('Awakening -Feelings of Light-','Awakening - Feelings of Light'),d=nice(ad(a) or ad(q and a)),mp=q['mp'],cd=q['cd'],first=q['first'],once=q['once'],fx=E(fxs))
        if any(tg=='2' and sc=='1' for _,tg,sc,_ in fxs): d['ally']=1
        if k=='ButMy': d['fx']=E(fx(G.AB['1800020139']));d['after']={'EvenIf':E(fx(G.AB['1800020140']))}
        if k=='EvenIf': d['needLB']=1
        mv[k]=d
    f=G.U[ID[n]];ls=G.LS.get(f['Uv6Rj1b0'],{}).get('Ga5V42LZ','')
    L=[(int(m[1]),m[2]) for m in re.finditer(r'ATK and MAG by (\d+)%.*?for "([^"]+)" units',ad(ls))]
    U_[n]=dict(uid=UID[n],name=G.UN['MST_UNIT_NAME_'+ID[n]],moves=mv,lb=E(LBFX[n]),pre=E(PREFX[n]),slots=4 if n in('Rhus','Fina') else 3,mpr=.15 if n=='Fina' else .08,mag=int(n=='Fina'),mod=1630 if n=='Fina' else 1580,el={'Taivas':0,'Lasswell':1,'Fina':6}.get(n,-1),lead=L)
    if n=='Daisy': U_[n]['slots4']='PhysRole'
json.dump(dict(units=U_,order=SIX,tap=CORD,races=RACE[1:]),open(OUT+'kits.json','w'),ensure_ascii=False,separators=(',',':'))
pre={};pl={};ref={}
for m in('best','sig'):
    for r in teams.RN:
        g=gear(m,'g',r);raw=json.load(open(f'{m}_g_{r}.json'))
        for u in SIX:
            b=raw[u];pre.setdefault(m,{}).setdefault(r,{})[u]=dict(g[u],i=b['wn']+b['an']+b['mn'],nw=len(b['wn']))
        P=json.load(open(f'six_{m}_{r}.json'))['plan'];P={int(t):v for t,v in P.items()}
        pl.setdefault('six',{}).setdefault(m,{})[r]=P
        t,bad,_=simulate(SIX,P,g,r,detail=True,cap=CORD);ref[f'six {m} {r}']=dict(tot=t,bad=len(bad))
        for k in('core','swing'):
            o,_=teams.TE[k];Q={t:{u:('LB' if s=='LB' else 'ATK' if s=='ATTACK' else s.split()) for u,s in p.items()} for t,p in teams.forrace(k,r,m).items()}
            pl.setdefault(k,{}).setdefault(m,{})[r]=Q
            t,bad,_=simulate(o,Q,g,r,detail=True,cap=[x for x in CORD if x in o]);ref[f'{k} {m} {r}']=dict(tot=t,bad=len(bad))
random.seed(5);rn=[]
for i in range(60):
    p={t:{u:rnd(u,t,3) if random.random()<.6 else 'LB' for u in SIX} for t in range(1,7)}
    r=random.choice(teams.RN);t,bad,_=simulate(SIX,p,gear('best','g',r),r,detail=True,cap=CORD);rn.append(dict(plan=p,race=r,tot=t,bad=len(bad)))
json.dump(dict(gear=pre,plans=pl),open(OUT+'presets.json','w'),ensure_ascii=False,separators=(',',':'))
json.dump(dict(ref=ref,rnd=rn),open(__import__('os').path.expanduser('~/workspaces/exvius-team-lab/tools/lab-export/reference.json'),'w'))
print({n:(len(v['moves']),v['lead']) for n,v in U_.items()});print({k:v['bad'] for k,v in ref.items() if v['bad']});print('empty names',[ (n,k) for n,v in U_.items() for k,m in v['moves'].items() if not m['d'] or m['n'].isdigit()])
print({k for v in U_.values() for m in v['moves'].values() for f in m['fx'] for k in [f[0]]})
