import copy,collections,json
from simf import info,an,G
from solve import KIT,ev,S
I=dict(__import__('simf').I)
I.update(Helt='1800020108',Demon='1800020064',Evil='1800020117',Sherna='1800020212',Domain='1800030173',CAEarth='1800030191',Stoneblade='1800020172',EarthBreak='1800018103',EarthAct='1800020032',SandOp='1800020089',
FIce='1800018045',Crystal='1800019807',IUB='1800019780',Flurry='1800019794',Resolve='1800019825',ClearIce='1800019814',Obl='1800019782',Insect='1800018101',
Netherworld='1800020245',SDual='1800020220',LifeD='1800020251',DBreak='1800018105',SFight='1800018056',Bonds='1800016782',FDark='1800016531',FDUB='1800016543',SDStance='1800019445',IUBW='1800018083',FIBreak='1800019402',TWH='1800018072',Analysis='1800018827',NoQ='1800018847',Feint='1800018860',EvilK='1800019429',Physalis='1800020270')
ID={'R&L':'810005127','Rhus':'810004927','Daisy':'810004627','Fina':'810004727','Taivas':'810004827','Lasswell':'810004327','Sephiroth':'810002027','Snovlinka':'810005027','Azure':'810003827','Kain':'810002527'}
for u in ID.values(): KIT.setdefault(u,G.unit_kit(u))
LB=lambda us:{u:'LB' for u in us}
core=['R&L','Daisy','Rhus','Taivas','Lasswell'];swing=['R&L','Daisy','Rhus','Lasswell','Fina'];p7=['Fina','Snovlinka','Kain','Azure','Sephiroth']
CORE={1:{'R&L':'Domain CAEarth Blood','Daisy':'PhysRole Stage Actress','Rhus':'Yen GuardianShadow FWater Stoneblade','Taivas':'Finish FFire Vatt','Lasswell':'FIce Crystal Mirage+'},
2:{'R&L':'Undermine FullUB SL+','Daisy':'Etude LightUB SL+ EarthBreak','Rhus':'LightUB SL+ Vernt Mirage+','Taivas':'TUB SL+ Runda','Lasswell':'IUB SL+ Mirage+'},3:LB(core),
4:{'R&L':'Soul Leadership SL','Daisy':'Arena SL EarthAct Scene','Rhus':'Twin SL FWater Stoneblade','Taivas':'EvenIf ButMy SL','Lasswell':'Resolve SL Flurry'},5:LB(core),
6:{'R&L':'CAEarth FFire SoulFusion','Daisy':'CoverP EarthAct Facade','Rhus':'GuardianShadow Vernt Stoneblade','Taivas':'EvenIf ButMy WarGod','Lasswell':'ClearIce Obl Mirage+'},
7:{'R&L':'Domain Undermine FillLB','Daisy':'Stage SandOp FillLB','Rhus':'FWater Harmoni Mirage+ FillLB','Taivas':'FFire Vatt FillLB','Lasswell':'FIce Mirage+ FillLB'},8:LB(core)}
SW={1:{'R&L':'Leadership CALight Blood','Daisy':'PhysRole Stage Actress','Rhus':'Yen GuardianShadow FWater Radiant','Lasswell':'Resolve FIce Crystal','Fina':'Blinding MageL Veil Dew'},
2:{'R&L':'Undermine FullUB SL+','Daisy':'Etude LightUB SL+ FEarth','Rhus':'LightUB SL+ Vernt Mirage+','Lasswell':'IUB SL+ Mirage+','Fina':'Penalty DualUB SL+ HBreak'},3:LB(swing),
4:{'R&L':'Soul Power SL','Daisy':'Arena SL LightAct Scene','Rhus':'Twin SL FWater Radiant','Lasswell':'Flurry SL FIce','Fina':'LBless EBless MageL SL'},5:LB(swing),
6:{'R&L':'Leadership CALight SoulFusion','Daisy':'CoverP LightAct Facade','Rhus':'GuardianShadow Vernt Radiant','Lasswell':'ClearIce Obl Mirage+','Fina':'ATTACK'},
7:{'R&L':'Undermine FFire FillLB','Daisy':'Stage Operetta FillLB','Rhus':'FWater Harmoni Mirage+ FillLB','Lasswell':'FIce Mirage+ FillLB','Fina':'Blinding EBless FillLB'},8:LB(swing)}
P7={1:{'Fina':'LBless Dew DualUB SL+','Snovlinka':'Netherworld SDual LifeD','Kain':'TWH SL+ Analysis','Azure':'SDStance IUBW SL+ Mirage+','Sephiroth':'Bonds SL+ FDark'},2:LB(p7),
3:{'Fina':'EBless HBreak Penalty SL','Snovlinka':'DBreak SL FillLB','Kain':'NoQ SL Feint','Azure':'FIBreak SL FillLB Mirage+','Sephiroth':'FDUB SL FillLB'},4:LB(p7)}
TE={'core':(core,CORE),'swing':(swing,SW),'p7':(p7,P7)}
def swap(d,t,u,a,b): d[t][u]=' '.join(b if x==a else x for x in d[t][u].split())
def forrace(k,r,mode='best'):
    q=copy.deepcopy(TE[k][1])
    if k!='p7':
        if r in('Dragon','Stone'): swap(q,2,'Daisy','Etude' if k=='core' else 'FEarth','Demon')
        if k=='core' and r in('Beast','Bird'): swap(q,1,'Taivas','Vatt','Evil');swap(q,2,'Taivas','Runda','WarGod');swap(q,6,'Taivas','WarGod','Vatt')
        if r in('Aquatic','Machine'): swap(q,1,'Rhus','Stoneblade' if k=='core' else 'Radiant','Sherna')
        if k=='core' and r=='Insect': swap(q,1,'Lasswell','Mirage+','Insect')
    else:
        if r in('Human','Fairy'): swap(q,1,'Azure','IUBW','EvilK')
        if r in('Aquatic','Machine'): swap(q,1,'Snovlinka','Netherworld','Physalis')
    if mode=='sig':
        if k=='swing': q[4]['Fina']='LBless EBless Sparkling SL';q[7]['Fina']='Blinding MageL Sparkling FillLB'
        if k=='core' and r=='Beast': swap(q,7,'Taivas','Vatt','Helt')
    return q
def mpof(n,b):
    u=ID[n];f=G.U[u];ctx=dict(unit=u,base=u[:-2]+'07',prim='MAG' if n=='Fina' else 'ATK',wtypes={G.EQ[x]['8DZGF4Nn'] for x in b['w']},equips=set(b['w']+b['a']),materia=set(b['m']),vc='401011101',twohand=len(b['w'])==1,dw=len(b['w'])==2,has_weapon=True)
    t=collections.Counter()
    for a in list(KIT[u])+[a for e in b['w']+b['a'] for a in G.EQ[e].get('t42Xb3jV','').split(',') if a]+[a for m in b['m'] for a in G.MAT[m]['t42Xb3jV'].split(',')]: t+=ev(a,ctx)
    return round(int(f['L0MX7edB'].split(',')[1])*(1+min(600,t['MP%'])/100))
def run(order,P,M):
    mp=dict(M);used={};once=set();log=[];bad=[]
    for t in P:
        for u in order:
            if t>1: mp[u]=min(M[u],mp[u]+int(M[u]*(.15 if u=='Fina' else .08))+(300 if t in(5,6) and 'R&L' in order else 0))
            if u=='Fina' and t<=4: mp[u]=M[u]
        st=dict(mp)
        for u in order:
            A=P[t][u].split()
            if A[0] in('LB','ATTACK'): continue
            for a in A:
                assert an(I[a]) in {an(z) for z in KIT[ID[u]]} or a=='EvenIf',(u,a)
                i=info(I[a]);k=(u,a)
                if i['once'] and k in once: bad.append((t,u,a,'once'))
                if i['once']: once.add(k)
                if t<i['first']: bad.append((t,u,a,'first',i['first']))
                if k in used and i['cd'] and t-used[k]<=i['cd']: bad.append((t,u,a,'cd'))
                used[k]=t
                if mp[u]<i['mp']: bad.append((t,u,a,'MP',mp[u],i['mp']))
                mp[u]-=i['mp']
                if a=='Soul':
                    for q in mp: mp[q]=min(M[q],mp[q]+500)
                if a=='Crystal': mp[u]=min(M[u],mp[u]+1000)
                if a=='EvenIf': mp[u]=min(M[u],mp[u]+500)
        log.append([t,st,dict(mp)])
    return log,bad
RN='any Beast Bird Aquatic Demon Human Machine Dragon Fairy Insect Stone Plant Reaper'.split()
OUT={}
for k,(order,_) in TE.items():
    OUT[k]={}
    for r in RN:
        b=json.load(open(f'{"p7" if k=="p7" else "pol"}_{r}.json'));q=forrace(k,r)
        M={u:mpof(u,b[u]) for u in order};log,bad=run(order,q,M)
        OUT[k][r]=dict(order=order,plan=q,mp=log,gear={u:b[u] for u in order})
        if __name__=='__main__' and (bad or r=='any'): print(k,r,M,'BAD' if bad else 'ok',bad)
