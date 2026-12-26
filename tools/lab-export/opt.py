from solve import *
own['880000029']=1  # equipped as an Item World-enhanced copy
random.seed(4)
def slot(x): return G.EQ[x]['znGsI4f8']
def pools(u,P):
    tys=set(G.U[u]['yY7U9TsP'].split(','));K=S if P=='ATK' else M
    p=collections.defaultdict(list)
    for e,n in own.items():
        if e in G.EQ and n>0 and G.EQ[e]['8DZGF4Nn'] in tys and G.EQ[e].get('8DZGF4Nn') not in('30','31'):
            s=slot(e);v=int(G.EQ[e].get(K) or 0)
            if v>=(230 if s=='1' else 80): p[s].append(e)
    mats=[]
    for m,n in own.items():
        if m in G.MAT and n>0 and G.MAT[m].get('g5bs7Y4j')!='1':
            ctx=dict(unit=u,base=u[:-2]+'07',prim=P,wtypes=set(),equips=set(),materia={m},vc=None,twohand=P=='MAG',dw=False,has_weapon=True)
            if '(' in MN(m) and False: continue
            mats.append(m)
    return p,mats
def trust(u):
    f=G.U[u];return {f['9mu4boy7'].split(':')[1],f['C74EmZ1I'].split(':')[1]}
def solve(u,P,use,dw,race=None,it=5,lock=None):
    p,mats=pools(u,P);tr=trust(u);avail=lambda x:own[x]-use[x]
    p={k:[x for x in v if avail(x)>0] for k,v in p.items()};mats=[m for m in mats if avail(m)>0]
    W=[x for x in p['1'] if (G.EQ[x].get('fUnkv59o')!='1')==dw] or p['1']
    best=None
    def ok(b):
        flat=b[0]+b[1]+b[2];cn=collections.Counter(flat)
        if any(cn[x]>avail(x) for x in cn): return False
        if len(set(b[2]))<4: return False
        if len(set(b[1][2:]))<2 : return False
        ten=[EN(e).split("'")[0] for e in b[1] if 'Celestite' in EN(e) and "'" in EN(e)]
        if len(ten)!=len(set(ten)): return False
        return bool(tr&set(flat))
    sc=lambda b:score(evalb(u,*b,prim=P),race) if ok(b) else -1
    for _ in range(it):
        for _ in range(500):
            b=(random.choices(W,k=2 if dw else 1),[random.choice(p['3']),random.choice(p['4'])]+random.sample(p['5'],2),random.sample(mats,4))
            f=random.choice(list(tr))
            if f in G.EQ and slot(f) in('3','4','5'):b[1][{'3':0,'4':1,'5':2}[slot(f)]]=f
            elif f in G.MAT:b[2][0]=f
            elif f in W:b[0][0]=f
            if ok(b):break
        cur=sc(b)
        while True:
            bb=None
            slots=[(0,i,W) for i in range(len(b[0]))]+[(1,0,p['3']),(1,1,p['4']),(1,2,p['5']),(1,3,p['5'])]+[(2,i,mats) for i in range(4)]
            for g,i,pool in slots:
                for x in pool:
                    n=(b[0][:],b[1][:],b[2][:]);n[g][i]=x;s=sc(n)
                    if s>cur*1.00001:cur,bb=s,n
            # paired moves for trust piece
            if bb is None:
                for (g,i,pa),(h,j,pb) in itertools.combinations(slots[len(b[0]):],2):
                    if len(pa)*len(pb)>900: continue
                    for x in pa:
                        for y in pb:
                            n=(b[0][:],b[1][:],b[2][:]);n[g][i]=x;n[h][j]=y;s=sc(n)
                            if s>cur*1.00001:cur,bb=s,n
            if bb is None:break
            b=bb
        if best is None or cur>best[0]:best=(cur,b)
    return best
if __name__=='__main__':
    use=collections.Counter();res={}
    for u,P,dw in [('810005127','ATK',False),('810004827','ATK',False),('810004727','MAG',False),('810004927','ATK',True),('810004627','ATK',True),('810004327','ATK',True)]:
        s,b=solve(u,P,use,dw);use.update(b[0]+b[1]+b[2]);e=evalb(u,*b,prim=P);res[u]=(b,{**e,'k':dict(e['k'])})
        print('\n##',SIX[u],f'{s:.4g}',[EN(x) for x in b[0]],[EN(x) for x in b[1]],[MN(x) for x in b[2]]);print(e)
    json.dump(res,open('builds.json','w'))
    # doc builds for comparison
    prior={'810005127':(['880000029'],['1100000832','1100000767','1100000735','1100000736'],['1500000271','881000097','881000161','1500000267']),
    '810004827':(['880000028'],['1100000727','1100000768','1100000753','1100000738'],['1500000272','1820000482','881000157','1500000276']),
    '810004927':(['302030300','304009400'],['1100000726','1100000768','880000187','1100000753'],['1500000249','1500000252','1820000482','1500000265']),
    '810004727':(['312007600'],['880000084','1100000707','1100000754','1100000738'],['1500000272','1500000252','881000159','1500000267'])}
    for u,b in prior.items(): e=evalb(u,*b,prim='MAG' if u=='810004727' else 'ATK');print('PRIOR',SIX[u],f'{score(e):.4g}',e)
