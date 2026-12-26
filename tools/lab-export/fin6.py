from opt6 import *
H={1:{'R&L':'CALight Blood FFire','Daisy':'PhysRole Stage Etude','Rhus':'LB','Taivas':'LB','Lasswell':'LB','Fina':'Blinding EBless LBless Dew'},
2:{'R&L':'LB','Daisy':'Actress>R&L FEarth LightUB SL+','Rhus':'LB','Taivas':'LB','Lasswell':'LB','Fina':'HBreak DualUB>R&L MageL SL+'},
3:{'R&L':'LB','Daisy':'LB','Rhus':'LB','Taivas':'EvenIf ButMy SL+','Lasswell':'Vow Resolve Mirage+','Fina':'LB'},
4:{'R&L':'LB','Daisy':'FillLB LightAct','Rhus':'FillLB LightUB Yen>R&L FWater','Taivas':'LB','Lasswell':'LB','Fina':'EBless FillLB Penalty'},
5:{'R&L':'LB','Daisy':'LB','Rhus':'LB','Taivas':'EvenIf ButMy Finish','Lasswell':'FillLB FIce','Fina':'LB'},
6:{'R&L':'Soul Domain CAEarth','Daisy':'FEarth Arena CoverP','Rhus':'Harmoni Stoneblade','Taivas':'LB','Lasswell':'LB','Fina':'EBless MageL'},
7:{'R&L':'FullUB SL+ Power','Daisy':'EarthBreak Stage SandOp','Rhus':'SL+','Taivas':'FFire TUB EvenIf','Lasswell':'Crystal IUB SL+','Fina':'LBless'},
8:{u:'LB' for u in SIX}}
P=lambda h:{t:{u:(v if v=='LB' else v.split()) for u,v in h[t].items()} for t in h}
MIN={'R&L':3,'Daisy':3,'Rhus':3,'Taivas':3,'Lasswell':3,'Fina':3}
DEFM={'R&L':['Leadership','MoE','SoulFusion'],'Daisy':['CoverP','Arena','LightAct','EarthAct','Scene','Facade'],'Rhus':['GuardianShadow','Vernt','Mirage+','Radiant','Stoneblade'],'Taivas':['Runda','Vatt','Helt'],'Lasswell':['Mirage+','Obl','ClearIce'],'Fina':['Veil','Dew','Sparkling']}
def cnt(a,b): return sum(1 for t in a for u in a[t] if a[t][u]!=b[t][u])
def slots(p):
    r=-9;o={}
    for t in p:
        o[t]=4 if r<=t-1 and t<=r+4 else 3
        a=p[t]['Daisy']
        if isinstance(a,list) and 'PhysRole' in a: r=t
    return o
def hill(p,g,race,edits,fill=False,extra=()):
    """best single changes, each must gain"""
    base=p;cur,_,bad,_=score(SIX,p,g,race,full=True)
    for _ in range(edits):
        best=(cur*1.002,None)
        for t in p:
            for u in SIX:
                A=p[t][u]
                if A=='LB': continue
                C=[c for c in CAND[u]+DEFM[u] if c.split('>')[0] not in {x.split('>')[0] for x in A}]
                n=4 if u in('Rhus','Fina') else slots(p)[t] if u=='Daisy' else 3
                for i in range(len(A)+1):
                    if i==len(A) and len(A)>=n: continue
                    for c in C:
                        q=copy.deepcopy(p)
                        if i==len(A): q[t][u].append(c)
                        else: q[t][u][i]=c
                        s=score(SIX,q,g,race)
                        if s>best[0]: best=(s,q)
        if not best[1]: break
        cur,p=best
    return p
def fillup(p,g,race):
    for t in p:
        for u in SIX:
            while isinstance(p[t][u],list):
                A=p[t][u];n=4 if u in('Rhus','Fina') else slots(p)[t] if u=='Daisy' else 3
                if len(A)>=n: break
                b0=score(SIX,p,g,race,full=True);best=None
                for c in DEFM[u]+CAND[u]:
                    if c in A or c.split('>')[0] in('FillLB','SL','PhysRole'): continue
                    for pos in(len(A),0):
                        q=copy.deepcopy(p);q[t][u].insert(pos,c);b=score(SIX,q,g,race,full=True)
                        if len(b[2])<=len(b0[2]) and b[0]>=b0[0]*.999:
                            v=b[0]/b0[0]+(.004 if c in DEFM[u] else 0)-.0005*DEFM[u].index(c) if c in DEFM[u] else b[0]/b0[0]
                            if best is None or v>best[0]: best=(v,q)
                if not best: break
                p=best[1]
    return p
def show(p,g,race):
    v,t,bad,log=score(SIX,p,g,race,full=True);print(f'{v/1e15:.0f}',[f'{x/1e15:.0f}' for x in t],f'{sum(t)/1e15:.0f}',bad)
    for l in log:
        T=l['t'];print(T,{u:(x if x=='LB' else ' '.join(x)) for u,x in p[T].items()});print('    gauge',l['start'][0],'mp end',l['end'][1],'mit',l['mit'],'rev',l['rev'],l['brk'])
if __name__=='__main__':
    g=gear('best','g','any');p=P(H);show(p,g,'any')
    p=hill(p,g,'any',6);p=fillup(p,g,'any');show(p,g,'any');json.dump(p,open('six_base.json','w'))
