from sim6 import *
import math,time
CAND={'R&L':'Domain CALight CAEarth Blood Undermine FullUB SL SL+ Soul Power Leadership FFire FillLB MoE'.split(),
'Daisy':'PhysRole Stage Etude LightUB SL SL+ EarthBreak FEarth Arena LightAct EarthAct SandOp Operetta FillLB CoverP'.split()+['Actress>'+u for u in('R&L','Fina','Lasswell','Taivas')],
'Rhus':'GuardianShadow FWater Radiant Stoneblade LightUB SL SL+ Twin Harmoni FillLB'.split()+['Yen>'+u for u in('R&L','Fina','Lasswell','Taivas','Daisy')],
'Taivas':'Finish Vatt TUB SL SL+ FillLB FFire WarGod EvenIf ButMy'.split(),
'Lasswell':'FIce Crystal IUB SL SL+ Flurry Resolve ClearIce Obl Vow FillLB'.split(),
'Fina':'Blinding MageL Penalty HBreak LBless EBless SL SL+ Sparkling FillLB'.split()+['DualUB>'+u for u in('Daisy','Rhus','R&L')]}
RACEADD={'Dragon':('Daisy','Demon'),'Stone':('Daisy','Demon'),'Beast':('Taivas','Evil'),'Bird':('Taivas','Evil'),'Aquatic':('Rhus','Sherna'),'Machine':('Rhus','Sherna'),'Insect':('Lasswell','Insect')}
CORD=['R&L','Lasswell','Rhus','Daisy','Taivas','Fina']
def score(o,p,g,race,W=.95,full=False):
    t,bad,log=simulate(o,p,g,race,detail=True,cap=[x for x in CORD if x in o]);v=0
    for i,(d,l) in enumerate(zip(t,log)):
        n=len(l['d']);k=1 if n>2 else .85 if n==2 else .6
        m=l['mit'];ok=min(max(m['mit18'],0),max(m['mit19'],0))>=75 or m['mitg']>=50
        v+=d*k*(1 if ok else .93)*W**i
    v*=.97**min(len(bad),40)
    return (v,t,bad,log) if full else v
def rnd(u,t,n): 
    k=min(n,len(CAND[u]));return random.sample(CAND[u],k)
def mutate(p,o):
    q={t:{u:(v if isinstance(v,str) else v[:]) for u,v in p[t].items()} for t in p};T=len(q)
    for _ in range(random.choice([1,1,1,2,3])):
        t=random.randint(1,T);u=random.choice(o);r=random.random();A=q[t][u]
        nmax=4 if u in('Rhus','Fina','Daisy') else 3
        if r<.12: q[t][u]='LB' if A!='LB' else rnd(u,t,3)
        elif r<.16:
            for w in o: q[t][w]='LB'
        elif r<.26:
            t2=random.randint(1,T);q[t][u],q[t2][u]=q[t2][u],q[t][u]
        elif r<.32 and T>1:
            t2=random.randint(1,T);q[t],q[t2]=q[t2],q[t]
        elif A in('LB','ATK'):
            if r<.45: q[t][u]=rnd(u,t,3)
        elif r<.72 and A: A[random.randrange(len(A))]=random.choice(CAND[u])
        elif r<.82:
            if len(A)<nmax: A.append(random.choice(CAND[u]))
        elif r<.88 and A: A.pop(random.randrange(len(A)))
        else:
            # move one ability from this turn to another
            t2=random.randint(1,T);B=q[t2][u]
            if A and isinstance(B,list) and t2!=t:
                m=A.pop(random.randrange(len(A)))
                if len(B)<nmax:B.append(m)
                else:
                    i=random.randrange(len(B));A.append(B[i]);B[i]=m
        for w in o:
            for tt in q:
                a=q[tt][w]
                if isinstance(a,list):
                    s=[];[s.append(x) for x in a if x.split('>')[0] not in [y.split('>')[0] for y in s]];q[tt][w]=s
    return q
def anneal(o,g,race,start,secs,seed,T0=.06):
    random.seed(seed);cur=start;cs=score(o,cur,g,race);best,bs=cur,cs;t0=time.time();n=0
    while (e:=(time.time()-t0)/secs)<1:
        T=T0*(1-e)**2+1e-4;q=mutate(cur,o);s=score(o,q,g,race);n+=1
        if s>=cs or random.random()<math.exp((s/cs-1)/T): cur,cs=q,s
        if s>bs: best,bs=q,s
    return bs,best,n
if __name__=='__main__':
    seed=int(sys.argv[1]);secs=float(sys.argv[2]);race=sys.argv[3];o=SIX;g=gear('best','g',race)
    if race in RACEADD: a,b=RACEADD[race];CAND[a].append(b)
    tag=sys.argv[5] if len(sys.argv)>5 else 'o6'
    src=sys.argv[4] if len(sys.argv)>4 else None
    src=None if src=='NONE' else src
    if src: start=json.load(open(src));start={int(k):v for k,v in start['plan'].items()}
    else:
        random.seed(seed);pat=[random.choice(['S','L']) for _ in range(8)];start={t:{u:('LB' if pat[t-1]=='L' else rnd(u,t,3)) for u in o} for t in range(1,9)}
    bs,b,n=anneal(o,g,race,start,secs,seed,.02 if src else .08)
    v,t,bad,_=score(o,b,g,race,full=True)
    json.dump(dict(score=bs,plan=b,tot=t,bad=bad,n=n),open(f'{tag}_{race}_{seed}.json','w'))
