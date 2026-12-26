import io,contextlib
with contextlib.redirect_stdout(io.StringIO()):
    from lbs import *
    from teams import info,mpof
import json,random,sys,copy
EL='Fire Ice Lightning Water Wind Earth Light Dark'.split()
NAMES=dict(I,EarthUB='1800020030',Dark='1800030197',CAFire='1800030162',CAIce='1800030165',MoE='1800030141',TwinRuin='1800030158',Flame='1800030057',Persona='1800020086',PersonaE='1800020084',Revival='1800020088',DemonS='1800020064',Vow='1800019810',Dimin='1800020005',WaterUB='1800018085',FireAura='1800020127',IceAura='1800020160',Water8='1800020183')
def body(a):
    r=G.AB[a]
    if r['2kq0BpnD'] in('130','157'): return G.AB[r['Ha9G5sCS'].split(',')[0]]
    return r
def fx(r,depth=0):
    """list of (kind,target,scope,params) ; target 1 enemy 2 ally 3 self"""
    out=[];T=r['2kq0BpnD'].split('@');P=r['Ha9G5sCS'].split('@');Q=r['a4hXTIm0'].split('@');Sc=(r.get('oPD4yL58') or '').split('@')
    for i,(t,p) in enumerate(zip(T,P)):
        v=p.split(',');tg=Q[i] if i<len(Q) else Q[-1];sc=Sc[i] if i<len(Sc) else '1'
        if t=='132': out.append(('later',tg,sc,(int(v[2]),v[0])))
        else: out.append((t,tg,sc,v))
    return out
FXC={}
def F(aid):
    if aid not in FXC: FXC[aid]=fx(body(aid) if aid in G.AB else None)
    return FXC[aid]
FIELD={r['Kj4V1iGe']:r for r in nd('tables/mst_decoded/F_FIELD_EFFECT_MST.ndjson')}
LBFX={}
def lbfx(n,lv=50):
    i=G.U[ID[n]]['PR2HIc71'];r=dict(LBR[i]);r['Ha9G5sCS']=LV[i][lv]['Ha9G5sCS'];return fx(r)
for n in SIX: LBFX[n]=lbfx(n)
PRE={n:[] for n in SIX}
for n in SIX:
    for a in G.unit_kit(ID[n]):
        r=G.AB.get(a)
        if r:
            for t,p in zip(r['2kq0BpnD'].split('@'),r['Ha9G5sCS'].split('@')):
                if t in('103','56'): PRE[n].append((a,p.split(',')[0]))
PREFX={n:[f for _,x in PRE[n] for f in fx(G.AB[x])] for n in SIX}
WT={'R&L':3,'Taivas':3}
class St:
    def __init__(s,order,gear,race):
        s.o=order;s.g=gear;s.r=race
        s.b={u:{} for u in order}   # (kind,key)->(value,last turn)
        s.en={};s.fa={};s.fe={}
        s.lb={u:6000 for u in order};s.late=[]
        s.M={u:gear[u]['mpmax'] for u in order};s.mp=dict(s.M)
RI={r:i for i,r in enumerate(RACE)} if isinstance(RACE,(list,tuple)) else {}
def put(d,k,v,t,dur):
    # same kind does not stack: keep separate instances, strongest live one counts
    d.setdefault(k,[]).append((v,t,t+dur-1))
def live(d,k,t): return max((v for v,a,z in d.get(k,()) if a<=t<=z),default=0)
def apply(s,u,effs,t,tgt=None):
    for k,tg,sc,v in effs:
        if tg=='1': who=None
        elif tg=='2': who=s.o if sc!='1' else [tgt or u]
        elif tg=='3': who=[u]
        else: who=[x for x in s.o if x!=u]
        if k=='3':
            d=int(v[4])
            for w in who or []: put(s.b[w],'ATK',int(v[0]),t,d);put(s.b[w],'MAG',int(v[2]),t,d)
        elif k=='120':
            for w in who: put(s.b[w],'LB',int(v[0]),t,int(v[1]))
        elif k=='149':
            m='P' if v[0]=='0' else 'M'
            for w in who:
                for e,x in enumerate(v[1].split('&')):
                    if int(x): put(s.b[w],('amp',m,e),int(x),t,int(v[3]))
        elif k in('92','93'):
            m='P' if k=='92' else 'M'
            for w in who:
                for q in v[:8]:
                    if '&' in q:
                        r,x=map(int,q.split('&'));put(s.b[w],('kill',m,r),int(x),t,int(v[8]))
        elif k=='171':
            mg=v[1]=='2' or (v[0]=='0' and v[1]=='0' and '126' not in v[2] )
            for w in who: put(s.b[w],('mod','M' if v[1]=='2' else 'P',v[5]),int(v[3])/100,t,min(99,int(v[4])))
        elif k=='95':
            for w in who:
                for e,x in enumerate(v[:8]):
                    if int(x): put(s.b[w],('imb',e),1,t,int(v[8]))
        elif k=='33' and tg=='1':
            for e,x in enumerate(v[:8]):
                if int(x)<0: put(s.en,('res',e),-int(x),t,int(v[9]))
        elif k=='24' and tg=='1':
            d=int(v[4]);put(s.en,'DEF',-int(v[1]),t,d);put(s.en,'SPR',-int(v[3]),t,d)
        elif k=='163':
            for w in v[0].split('&'): put(s.en,('imp',int(w)),int(v[1]),t,int(v[4]))
        elif k=='160':
            r=FIELD[v[0]]
            for q,p in zip(r['2kq0BpnD'].split('@'),r['Ha9G5sCS'].split('@')):
                L=list(map(int,p.split(',')))
                if q=='2': s.fe=dict(v=[-x for x in L],end=t+int(r['k6Y8ysMA'])-1)
                if q=='10': s.fa=dict(v=L,end=t+int(r['k6Y8ysMA'])-1)
        elif k=='125':
            for w in who: s.lb[w]=min(6000,s.lb[w]+int(v[0]))
        elif k=='17':
            for w in who: s.mp[w]=min(s.M[w],s.mp[w]+int(v[0]))
        elif k=='64':
            for w in who: s.mp[w]=min(s.M[w],s.mp[w]+s.M[w]*int(v[1])//100)
        elif k in('18','19'):
            for w in who: put(s.b[w],'mit'+k,int(v[0]),t,int(v[1]))
        elif k=='101':
            for w in who: put(s.b[w],'mitg',int(v[0]),t,int(v[1]))
        elif k=='27':
            for w in who: put(s.b[w],'rev',1,t,int(v[1]))
        elif k=='later': s.late.append((t+v[0],u,v[1]))
        elif k=='99': # Taivas combo: strong version right after Even If in the same multicast
            pass
CB={'R&L':0,'Taivas':0}
def dmg(s,u,t,parts=False):
    e=s.g[u]['e'];mg=u=='Fina';m='M' if mg else 'P';b=s.b[u]
    stat=e[0]+1007*(s.lead(u)+live(b,'MAG' if mg else 'ATK',t))/100
    mod=(1630 if mg else 1580)+sum(live(b,k,t) for k in b if isinstance(k,tuple) and k[0]=='mod' and k[1]==m)
    if u=='Taivas': els=[0]
    elif u=='Lasswell': els=[1]
    elif u=='Fina': els=[6]
    else:
        els=[k[1] for k in b if isinstance(k,tuple) and k[0]=='imb' and live(b,k,t)]
    if els:
        amp=sum(live(b,('amp',m,x),t)+(s.fa['v'][x] if s.fa and s.fa['end']>=t else 0) for x in els)/len(els)
        res=sum(live(s.en,('res',x),t)+(s.fe['v'][x] if s.fe and s.fe['end']>=t else 0) for x in els)/len(els)
    else: amp=res=0
    lb=min(300,e[1])+live(b,'LB',t);imp=min(live(s.en,('imp',w),t) for w in s.g[u]['wt'])
    R=range(1,13) if s.r=='any' else [RACE.index(s.r)]
    kill=sum(1+(e[4][r-1]+max(live(b,('kill',m,r),t),live(b,('kill',m,0),t)))/100 for r in R)/len(R)
    d=stat*stat*2.3*.925*mod*e[2]*e[3]*(1+lb/100)*(1+imp/100)*(1+amp/100)*(1+res/100)*kill
    return (d,dict(atk=live(b,'MAG' if mg else 'ATK',t),mod=mod,lb=lb,imp=imp,amp=amp,res=res,kill=kill,el=[EL[x] for x in els])) if parts else d
SOLOAUTO={}
def lead_all(u): return 2000
INFO={}
def inf(a):
    if a not in INFO:
        x=G.AB[a];q=info(a);q['mp']=int(body(a).get('8cY9hejo') or 0) if x['2kq0BpnD']=='130' else q['mp'];INFO[a]=q
    return INFO[a]
def simulate(order,plan,gear,race='any',acts=None,detail=False,cap=None):
    """plan[t][u] = 'LB' | list of moves ('Move' or 'Move>Ally') ; caps on moves checked. returns total list, bad count, log"""
    s=St(order,gear,race);s.lead=lead_all
    for u in order: apply(s,u,PREFX[u],1)
    bad=[];used={};once=set();tot=[];log=[];lbu={u:-9 for u in order};role=-9
    for t in sorted(plan):
        if t>1:
            for u in order:
                s.mp[u]=min(s.M[u],s.mp[u]+int(s.M[u]*(.15 if u=='Fina' else .08)));s.lb[u]=min(6000,s.lb[u]+400)
        now=[x for x in s.late if x[0]==t];s.late=[x for x in s.late if x[0]!=t]
        for _,u,a in now: apply(s,u,fx(G.AB[a]),t)
        st=(dict(s.lb),dict(s.mp));mit0=None
        for u in order:
            A=plan[t][u]
            if A=='LB': continue
            if A=='ATK': s.lb[u]=min(6000,s.lb[u]+600);continue
            n=4 if u in('Rhus','Fina') or (u=='Daisy' and role<=t-1 and t<=role+5-1+0) else 3
            if len(A)>n: bad.append((t,u,'slots',len(A)))
            if len({x.split('>')[0] for x in A})<len(A): bad.append((t,u,'dup'))
            prev=None
            for m in A:
                nme,_,tg=m.partition('>');a=NAMES[nme];q=inf(a);k=(u,nme);nb=len(bad)
                if q['once'] and k in once: bad.append((t,u,nme,'once'))
                if t<q['first']: bad.append((t,u,nme,'first'))
                if q['cd'] and k in used and t-used[k]<=q['cd']: bad.append((t,u,nme,'cd'))
                if nme=='EvenIf' and lbu[u]!=t-1: bad.append((t,u,nme,'needs LB last turn'))
                if s.mp[u]<q['mp']: bad.append((t,u,nme,'MP',s.mp[u],q['mp']))
                if len(bad)>nb: continue
                used[k]=t
                if q['once']: once.add(k)
                s.mp[u]-=q['mp']
                if nme=='ButMy': apply(s,u,fx(G.AB['1800020140' if prev=='EvenIf' else '1800020139']),t)
                else: apply(s,u,F(a),t,tg or None)
                if nme=='PhysRole': role=t
                prev=nme
        d=0;who=[u for u in order if plan[t][u]=='LB'];det={}
        for u in [x for x in (cap or ['R&L','Lasswell','Rhus','Daisy','Taivas','Fina']) if x in who]:
            if s.lb[u]<6000: bad.append((t,u,'gauge',s.lb[u]));continue
            s.lb[u]=0;lbu[u]=t
            pre=[f for f in LBFX[u] if f[0] in('33','163','24')]
            apply(s,u,pre,t)
            if detail: x,p=dmg(s,u,t,True);det[u]=(x,p)
            else: x=dmg(s,u,t)
            d+=x;apply(s,u,[f for f in LBFX[u] if f not in pre and f[0]!='125'],t)
        tot.append(d)
        if detail:
            dz=[u for u in order if u in s.b]
            log.append(dict(t=t,start=st,end=(dict(s.lb),dict(s.mp)),d=det,mit={k:min(live(s.b[u],k,t) for u in order) for k in('mit18','mit19','mitg')},rev=min(live(s.b[u],'rev',t) for u in order),brk=(live(s.en,'DEF',t),live(s.en,'SPR',t))))
    return tot,bad,log
def gear(mode,grp,race):
    g=json.load(open(f'{mode}_{grp}_{race}.json'));out={}
    for u,b in g.items():
        e=b['e'];out[u]=dict(e=[e['stat'],e['lb'],e['var'],e['chain'],[e['k'].get(x,0) for x in RACE[1:]]],mpmax=mpof(u,b),wt=sorted({int(G.EQ[x]['8DZGF4Nn']) for x in b['w']}))
    return out
