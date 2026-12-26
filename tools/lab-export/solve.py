from lib import *
import zipfile,random,itertools
z=zipfile.ZipFile(__import__('os').environ['LAB_SAVE']);c=json.loads(z.read('campaign.json'))
own=collections.Counter()
for i in c['inventory']['items']:
    if i['item_type']==22: own[str(i['item_id'])]+=i['count']
for i in c['inventory']['equipment']: own[str(i['item_id'])]+=i['count']
EN=lambda e:G.EN.get('MST_EQUIP_ITEM_NAME_'+e,e)
MN=lambda m:an(G.MAT[m]['t42Xb3jV'].split(',')[0])
# lasswell trust gear will exist once he is raised
RACE=['','Beast','Bird','Aquatic','Demon','Human','Machine','Dragon','Fairy','Insect','Stone','Plant','Reaper']
S='9NBV1XCS';M='84FJM3PD'
EXTRA={'880000121':1,'881000153':1}
own.update(EXTRA)
ELW=lambda e:G.EQ[e].get('Jn6BbR2P')
def killers(ids,ctx):
    k=collections.Counter()
    for a in ids:
        r=G.AB.get(a)
        if not r or r.get('Isb1GDe2')!='4':continue
        u=r.get('6p90IFnC','')
        if u and not(ctx['unit'] in u.split(',') or ctx['base'] in u.split(',')):continue
        for t,p in zip(r['2kq0BpnD'].split('@'),r['Ha9G5sCS'].split('@')):
            if t=='11':
                v=p.split(',');R_=v[0].split('&');P=(v[1] if ctx['prim']=='ATK' else v[2]).split('&')
                for i,x in enumerate(R_): k[RACE[int(x)]]+=int(P[min(i,len(P)-1)])
    return k
_ev=G.eval_ability
def ev(a,ctx):
    r=G.AB.get(a)
    if r and r.get('6p90IFnC'):
        us=r['6p90IFnC'].split(',')
        if ctx['base'] in us and ctx['unit'] not in us: ctx={**ctx,'unit':ctx['base']}
    return _ev(a,ctx)
KIT={u:G.unit_kit(u) for u in SIX}
def evalb(u,w,arm,mats,vc='401011101',prim='ATK',detail=False,pots=True):
    eqs=w+arm;ex='1500000277';ms=mats+[ex]
    dw=len(w)==2;two=len(w)==1 and G.EQ[w[0]].get('fUnkv59o')=='1'
    ctx=dict(unit=u,base=u[:-2]+'07',prim=prim,wtypes={G.EQ[x]['8DZGF4Nn'] for x in w},equips=set(eqs),materia=set(ms),vc=vc,twohand=two,dw=dw,has_weapon=True)
    ids=list(KIT[u]);t=collections.Counter()
    ex_ids=[]
    seen=set()
    for e in eqs:
        for a in G.EQ[e].get('t42Xb3jV','').split(','):
            if a and not(an(a).endswith("Tenet+") and a in seen): ex_ids.append(a);seen.add(a)
    for m in ms: ex_ids+=[a for a in G.MAT[m]['t42Xb3jV'].split(',') if a]
    for r in G.VCL[vc]:
        for a in r['1Zsh27mS'].split(','):
            cond=G.VC_COND.get((vc,a),'')
            if cond and not('The Guardians' in cond or 'FFBE' in cond): continue
            ex_ids.append(a)
    inn=collections.Counter()
    for a in ids: inn+=ev(a,ctx)
    t+=inn
    for a in ex_ids: t+=ev(a,ctx)
    P=prim;td=('TDW_' if dw else 'TDH_')+P
    eqstat=sum(int(G.EQ[e].get(S if P=='ATK' else M) or 0) for e in eqs)
    base=837 if pots else 740
    pc=min(600,t[P+'%']);tdv=min(400,t[td]);flat=min(10000,t[P+'_flat'])
    stat=(base+170)*(1+pc/100)+flat+eqstat*(1+tdv/100)
    k=killers(ids+ex_ids,ctx)
    var=[tuple(map(int,G.EQ[x].get('u2I6pR9T','100,100').split(','))) for x in w];v=sum((a+b)/2 for a,b in var)/len(var)/100
    chain=4+min(200,t['CHAIN%'])/100+(2 if dw and '1800016521' in ids else 0)
    lb=min(300,t['LB%'])
    return dict(stat=round(stat),pc=t[P+'%'],td=t[td],flat=flat,eq=eqstat,lb=t['LB%'],ch=t['CHAIN%'],chain=chain,var=v,k=k,base=base)
def score(b,race=None,buffpc=3000):
    s=b['stat']+1007*buffpc/100
    kk=sum(1+min(300,b['k'][r])/100 for r in RACE[1:])/12
    return s*s*b['var']*b['chain']*(1+(min(300,b['lb'])+500)/100)*(kk if race is None else 1+min(300,b['k'][race])/100)
if __name__=='__main__':
    print({e:own[e] for e in ('302030300','880000029','880000028','1100000728')})
    print([ (EN(str(i['item_id'])),i['item_id'],i['count'],G.EQ[str(i['item_id'])].get(S),G.EQ[str(i['item_id'])].get(M)) for i in c['inventory']['equipment'] if str(i['item_id']) in G.EQ and max(int(G.EQ[str(i['item_id'])].get(S) or 0),int(G.EQ[str(i['item_id'])].get(M) or 0))>=80])
    print([i for i in c['inventory']['equipment'] if str(i['item_id']) not in G.EQ])
    for a in '918591 918592 918593 918673 918674 918675'.split(): print(a,an(a),G.AB[a]['2kq0BpnD'],G.AB[a]['Ha9G5sCS'],G.AB[a].get('6p90IFnC'))
    b=[('810004627',['1100000829','309009100'],['880000085','1100000768','1100000754','1100000753'],['1500000249','1500000265','1500000272','1500000246']),
       ('810005127',['880000029'],['1100000728','1100000768','1100000736','1100000738'],['1500000267','1500000272','1500000271','881000161'])]
    for x in b: print(evalb(*x))
    x=G.U['810005127'];print({k:v for k,v in x.items() if len(str(v))<40})
    print([r for r in c['roster'] if r['master_id']=='810005127'])
