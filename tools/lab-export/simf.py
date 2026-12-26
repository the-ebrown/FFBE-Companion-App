from lib import *
import re
# name: (id, mp, cd, first_turn, once, dur, tags)
def info(a):
    x=G.AB[a];p=x['Ha9G5sCS'].split('@')[0].split(',');t=x['2kq0BpnD']
    if t=='130': n,st=map(int,p[2].split(':'));return dict(cd=n,first=1 if st==n else n+1,once=0,mp=int(x.get('8cY9hejo') or 0))
    if t=='157': return dict(cd=0,first=1,once=1,mp=int(x.get('8cY9hejo') or 0))
    return dict(cd=0,first=1,once=0,mp=int(x.get('8cY9hejo') or 0))
I={'Yen':'1800020210','GuardianShadow':'1800020185','FWater':'153200','Radiant':'1800020173','LightUB':'1800020030','SL+':'1800016527','SL':'1800016526','Vernt':'1800020194','Mirage+':'243143','Twin':'1800020195','Harmoni':'1800020192','FillLB':'1800016525',
'Leadership':'1800030171','CALight':'1800030194','Blood':'1800030160','Undermine':'1800030156','FullUB':'1800030139','Soul':'1800030168','Power':'1800030147','FFire':'152730','SoulFusion':'1800030142',
'PhysRole':'1800020068','Stage':'1800020044','Actress':'1800020054','Etude':'1800020066','FEarth':'1800018051','Arena':'1800020080','Scene':'1800020035','CoverP':'709021','LightAct':'1800020034','Facade':'1800020087','Operetta':'1800020093',
'Blinding':'1800019975','MageL':'1800018060','Veil':'1800020012','Dew':'1800020009','Penalty':'1800020022','DualUB':'1800019961','HBreak':'1800018104','LBless':'1800019995','EBless':'1800020016','Sparkling':'1800019963',
'Finish':'1800020134','Vatt':'1800020107','TUB':'1800020105','Runda':'1800020141','EvenIf':'1800017999','ButMy':'1800020138','WarGod':'1800020150'}
MPX={'R&L':(998,.08),'Rhus':(902,.08),'Daisy':(2150,.08),'Fina':(1636,.15),'Taivas':(783,.08)}
P={1:{'R&L':'Leadership CALight Blood','Rhus':'Yen GuardianShadow FWater Radiant','Daisy':'PhysRole Stage Actress','Fina':'Blinding MageL Veil Dew','Taivas':'Finish FFire Vatt'},
2:{'R&L':'Undermine FullUB SL+','Rhus':'LightUB SL+ Vernt Mirage+','Daisy':'Etude LightUB SL+ FEarth','Fina':'Penalty DualUB SL+ HBreak','Taivas':'TUB SL+ Runda'},
3:{u:'LB' for u in MPX},
4:{'R&L':'Soul Power SL','Rhus':'Twin SL FWater Radiant','Daisy':'Arena SL LightAct Scene','Fina':'LBless EBless MageL SL','Taivas':'EvenIf ButMy SL'},
5:{u:'LB' for u in MPX},
6:{'R&L':'Leadership CALight SoulFusion','Rhus':'GuardianShadow Vernt Radiant','Daisy':'CoverP LightAct Facade','Fina':'ATTACK','Taivas':'EvenIf ButMy WarGod'},
7:{'R&L':'Undermine FFire FillLB','Rhus':'FWater Harmoni Mirage+ FillLB','Daisy':'Stage Operetta FillLB','Fina':'Blinding EBless FillLB Sparkling','Taivas':'FFire Vatt FillLB'},
8:{u:'LB' for u in MPX}}
def run(MPX,P):
    mp={u:m for u,(m,_) in MPX.items()};used={};once=set();log=[];bad=[]
    for t in P:
        st={}
        for u,(m,r) in MPX.items():
            if t>1: mp[u]=min(m,mp[u]+int(m*r)+(300 if t in(5,6) else 0))
            if u=='Fina' and t<=4: mp[u]=m
            st[u]=mp[u]
        for u in ['R&L','Daisy','Rhus','Taivas','Fina']:
            acts=P[t][u].split()
            if acts[0] in('LB','ATTACK'): continue
            if len(set(acts))!=len(acts): bad.append((t,u,'dup'))
            for a in acts:
                i=info(I[a]);k=(u,a)
                if i['once'] and k in once: bad.append((t,u,a,'once'))
                if i['once']: once.add(k)
                if t<i['first']: bad.append((t,u,a,'not ready until',i['first']))
                if k in used and t-used[k]<=i['cd'] and i['cd']: bad.append((t,u,a,'cd',i['cd']))
                used[k]=t
                if mp[u]<i['mp']: bad.append((t,u,a,'MP',mp[u],i['mp']))
                mp[u]-=i['mp']
                if a=='Soul':
                    for q in mp: mp[q]=min(MPX[q][0],mp[q]+500)
                if a=='EvenIf': mp[u]=min(MPX[u][0],mp[u]+500)
        log.append((t,st,dict(mp)))
    return log,bad
