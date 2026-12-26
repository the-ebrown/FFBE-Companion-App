# units.py (Team Lab): reads every Neo Vision+ unit's moves, limit burst and starting effects from the game's tables, for the Turn planner.
#   python3 tools/lab-export/units.py <ids.json: companion id -> game id> <decoded tables> <folder with F_FIELD_EFFECT_MST> [--write]
# Writes data/lab/units/<id>.json (same shape as a unit in kits.json) and data/lab/units-index.json. The six units in kits.json were checked by
# hand and stay as they are; they are read here too, and every difference is printed.
import sys,os,re,json,collections
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
IDS,TB,TF=json.load(open(sys.argv[1])),sys.argv[2],sys.argv[3]
SITE=os.path.abspath(os.path.dirname(os.path.abspath(__file__))+'/../../site/games/ffbe/data')
rows=lambda d,f:(json.loads(l) for l in open(os.path.join(d,f)) if l.strip())
LBR={r['PR2HIc71']:r for r in rows(TB,'F_LIMITBURST_MST.ndjson')};LV=collections.defaultdict(dict)
for r in rows(TB,'F_LIMITBURST_LV_MST.ndjson'): LV[r['PR2HIc71']][int(r['7wV3QZ80'])]=r
FIELD={r['Kj4V1iGe']:r for r in rows(TF,'F_FIELD_EFFECT_MST.ndjson')}
COUNT={'3','120','149','92','93','171','95','33','24','163','160','125','17','64','18','19','101','27','solo','100'}
HELP={'96','118','127','1018','2','16','8','30','5','7','89','4','54','153','154','65'}   # shown and used to fill empty slots, not in the damage number
split=lambda r:list(zip(r['2kq0BpnD'].split('@'),r['Ha9G5sCS'].split('@'),(r.get('a4hXTIm0') or '').split('@')+['']*20,(r.get('oPD4yL58') or '').split('@')+['']*20))
DROP=collections.Counter()
def fx(r,me,depth=0):
    """the effect rows of an ability, as the simulator reads them"""
    out=[]
    for t,p,tg,sc in split(r):
        v=p.split(',');tg=tg or (r.get('a4hXTIm0') or '3').split('@')[-1];sc=sc or '1'
        if t=='132':
            x=G.AB.get(v[0])
            if x and depth<2 and len(v)>2:
                y=fx(x,me,depth+1)
                if y: out.append(['later',tg,sc,[int(v[2])],y])
        elif t=='160':
            f=FIELD.get(v[0])
            if f: out.append(['160',tg,sc,[int(f['k6Y8ysMA'])],[[q,[int(n) for n in z.split(',')]] for q,z in zip(f['2kq0BpnD'].split('@'),f['Ha9G5sCS'].split('@')) if q in('2','10')]])
        elif t=='165':   # chains alone: counts when it is about the limit burst
            w=v[0].split('&')
            if v[0]=='0' or me['lb'] in w or set(w)&{me['uid'],me['g'],me['g'][:-2]+'07'}: out.append(['solo','3','0',[v[2]]])
        elif t=='100' and v[0].split('&')[0]=='2' and len(v)>3 and '3' not in v[0]:
            for a in v[1].split('&'):
                if a in G.AB: out.append(['100',tg,'0',[a,int(v[3])]]);me['unlock'].setdefault(a,1)
        elif t in('171','1023'):   # limit burst power; which bursts it is for: 1 physical, 2 magic, 0 by the damage types listed
            ty=set(v[2].split('&'));amt,n,key=(v[3],v[4],v[5]) if t=='171' else (v[3],'1',v[10])
            sch=['P'] if v[1]=='1' else ['M'] if v[1]=='2' else [s for s,k in (('P',{'1','21','72'}),('M',{'15','40'})) if ty==set('0') or ty&k]
            if '1016' in ty and v[1]=='0': sch=[me['mag'] and 'M' or 'P'] if me['morale'] else []
            if tg=='3': sch=[s for s in sch if (s=='M')==bool(me['mag'])]
            for s in sch: out.append(['171',tg,sc,['0','2' if s=='M' else '1','0',amt,n,key,'0']])
        else: out.append([t,tg,sc,v])
    return out
num=lambda x:int(x) if re.fullmatch(r'-?\d+',str(x)) else 0
def useful(f):
    k,tg,_,v=f[:4]
    if k=='later': return any(useful(x) for x in f[4])
    if k in HELP: return True
    if k not in COUNT: return False
    if k=='160': return bool(f[4])
    if k in('3','24','33','95'): return any(num(x) for x in v[:4 if k in('3','24') else 8]) and not(k in('24',) and tg!='1')
    return True
can=lambda u,t:int(any(t(x) for o in u['moves'].values() for f in o['fx'] for x in ([f]+(f[4] if f[0]=='later' else []))))
clean=lambda s:re.sub(r'\s+',' ',re.sub(r'<br>|\s/\s|\n','; ',s)).strip(' ;')
def unit(i):
    u=IDS[i];f=G.U[u];d=json.load(open(f'{SITE}/units/{i}.json'));lb=f['PR2HIc71'];r=dict(LBR[lb]);m=min(50,max(LV[lb]));r['Ha9G5sCS']=LV[lb][m]['Ha9G5sCS']
    ty=r['2kq0BpnD'].split('@');me=dict(uid=i,g=u,lb=lb,unlock={},mag=0,morale=0)
    mod=0;at=None
    for n,(t,p,_,_) in enumerate(split(r)):
        v=p.split(',')
        x,mg=(int(v[6]),0) if t=='1' else (int(v[5]),1) if t=='15' else (int(v[0]),int(v[1]=='2')) if t=='1016' else (0,0)
        if x>mod*100: mod=x/100;at=n;me['mag']=mg;me['morale']=int(t=='1016')
    if at is None: me['mag']=int(num(f['Y9H6TWnv'].split(',')[1])>num(f['o7Ynu1XP'].split(',')[1]))
    kit=[a for a in dict.fromkeys(G.unit_kit(u)) if a in G.AB];PAS=[a for a in kit if G.AB[a].get('KosY4a18')!='2'];ACT=[a for a in kit if G.AB[a].get('KosY4a18')=='2']
    pre=[];slots=1;alone=set();mpr=0
    for a in PAS:
        for t,p,tg,sc in split(G.AB[a]):
            v=p.split(',')
            if t in('103','56','104') and v[0] in G.AB: pre+=fx(G.AB[v[0]],me)
            if t=='102' and '5' in v[0].split('&') or t=='102' and '3' in v[0].split('&'):
                if int(v[3])>=slots: slots=int(v[3]);alone=set(v[2].split('&'))-{'0',''} if '5' in v[0].split('&') else set()
            if t=='32': mpr+=int(v[0])
    tx={}
    for s in d['skills']: tx.setdefault(s['name'],s['effects'])
    lbfx=[x for x in fx(r,me) if x[0]!='solo'];solo=int(any(x[0]=='solo' for x in fx(r,me)))
    def move(a,lock=0):
        q=G.AB[a];b,cd,first,uses=q,0,1,0
        for _ in range(2):
            k=b['2kq0BpnD'];v=b['Ha9G5sCS'].split(',')
            if k=='130':
                n,st=(list(map(int,v[2].split(':')))+[0])[:2];cd,first=n,(1 if st>=n else n-st+1);b=G.AB.get(v[0],b)
            elif k=='157': uses=max(1,int(v[2]));b=G.AB.get(v[0],b)
            else: break
        mp=num((b if q['2kq0BpnD']=='130' and num(b.get('8cY9hejo')) else q).get('8cY9hejo'))
        o=dict(n=an(a),mp=mp,cd=cd,first=first,once=int(uses==1),fx=[])
        if uses>1: o['uses']=uses
        if b['2kq0BpnD']=='99':   # a combo: one version after a certain move, another otherwise
            v=b['Ha9G5sCS'].split(',');al=[v[k] for k in(1,3,5) if k<len(v)]
            if len(al)==3 and all(x in G.AB for x in al): o['fx']=fx(G.AB[al[2]],me);o['after']={al[0]:fx(G.AB[al[1]],me)}
        else: o['fx']=fx(b,me)
        for t in b['2kq0BpnD'].split('@'):
            if t=='1014': uses=1;o['once']=1
        s=clean(ad(a));e=tx.get(an(a));o['d']='; '.join(e) if e and (not s or 'long description' in s or 'other effects' in s) else s
        if any(x[1] in('2','5') and x[2]=='1' for x in o['fx']): o['ally']=1
        if a in alone: o['alone']=1
        if lock: o['lock']=1
        return o
    mv={}
    for a in ACT: mv[a]=move(a)
    for a in [x for x in me['unlock'] if x not in mv]: mv[a]=move(a,1)
    for a in list(mv):
        if a in me['unlock'] and a not in ACT: mv[a]['lock']=1
        o=mv[a]
        if not any(useful(x) for x in o['fx']) and not any(useful(x) for y in o.get('after',{}).values() for x in y): del mv[a];DROP['no effect the planner uses']+=1
    names=collections.Counter(o['n'] for o in mv.values())
    ls=(d.get('leader') or {}).get('effects',[]);L=[]
    for e in ls:
        if re.match('In morale',e): break
        q=re.search(r'ATK(?: and |, DEF, )MAG.*?\((\d+)%\).*? to all (.*?)\s*allies',e)
        if q: L+=[[int(q[1]),w.strip()] for w in re.split(r', or |, | or ',q[2]) if w.strip()] or [[int(q[1]),'*']]
    t=json.dumps(d['skills'],ensure_ascii=False);el=[n for n,x in enumerate((r.get('Jn6BbR2P') or '').split(',')) if x not in('','0')]
    fr=[];hits=[]
    if at is not None: hits=[tuple(map(int,x.split(':')[:2])) for x in (lambda l:l[at] if at<len(l) and ':' in l[at] else max(l,key=len))((r.get('a9DvZ70c') or '').split('@')).split('-') if ':' in x]
    U=dict(uid=i,name=d['name'],moves=mv,lb=lbfx,pre=[x for x in pre if x[0]!='100' or x[3][0] in mv],slots=slots,mpr=mpr/100,mag=me['mag'],mod=round(mod),el=el[0] if len(el)==1 else el if el else -1,lead=L,fr=[a for a,_ in hits],fw=[b for _,b in hits],solo=solo,spd=1+int('speed at which elemental chains stack by 100%' in t or 'speed at which non-elemental chains stack by 100%' in t),role=d.get('roles') or [])
    if at is None and '124' in ty: U['evoke']=1
    return U
if __name__=='__main__':
    K=json.load(open(SITE+'/lab/kits.json'));six={v['uid']:k for k,v in K['units'].items()};out={}
    for i in IDS:
        try: out[i]=unit(i)
        except Exception as e: print('FAILED',i,G.UN.get('MST_UNIT_NAME_'+IDS[i]),repr(e));raise
    s=lambda x:json.dumps(x,sort_keys=True)
    for i,k in six.items():
        A,B=K['units'][k],out[i];by=collections.defaultdict(list)
        for a,o in B['moves'].items(): by[o['n'].replace(' ','').lower()].append(o)
        print('==',k,len(A['moves']),'by hand,',len(B['moves']),'read')
        for f in('slots','mpr','mag','mod','el','lead','fr','fw','solo','spd','lb','pre'):
            if s(A[f])!=s(B[f]): print('  ',f,s(A[f])[:300],'|',s(B[f])[:300])
        for a,o in A['moves'].items():
            c=by.get(o['n'].replace(' ','').lower())
            if not c: print('   missing',a,o['n']);continue
            q=min(c,key=lambda q:sum(s(o.get(f))!=s(q.get(f)) for f in('mp','cd','first','once','fx')))
            for f in('mp','cd','first','once','fx','ally','after'):
                if s(o.get(f))!=s(q.get(f)): print('   ',a,f,s(o.get(f))[:260],'|',s(q.get(f))[:260])
    print(DROP,'units',len(out));n=[len(u['moves']) for u in out.values()];print('moves',min(n),sum(n)/len(n),max(n))
    print('slots',collections.Counter(u['slots'] for u in out.values()),'mpr',collections.Counter(u['mpr'] for u in out.values()),'spd',collections.Counter(u['spd'] for u in out.values()),'solo',collections.Counter(u['solo'] for u in out.values()))
    print('no leader',[u['name'] for u in out.values() if not u['lead']]);print('no hit',[(u['name'],u.get('evoke')) for u in out.values() if not u['mod']]);print('no frames',[u['name'] for u in out.values() if u['mod'] and not u['fr']]);print('weights',[(u['name'],sum(u['fw'])) for u in out.values() if u['mod'] and not 95<=sum(u['fw'])<=105])
    print('locks',[(u['name'],o['n']) for u in out.values() for o in u['moves'].values() if o.get('lock')][:40])
    if '--write' in sys.argv:
        os.makedirs(SITE+'/lab/units',exist_ok=True);tot=0
        for i,u in out.items():
            if i in six: continue
            x=json.dumps(u,ensure_ascii=False,separators=(',',':'));tot+=len(x);open(f'{SITE}/lab/units/{i}.json','w').write(x)
        ix={i:dict(n=u['name'],r=u['role'],b='M' if u['mod'] and u['mag'] else 'P' if u['mod'] else 'E' if u.get('evoke') else '',m=u['mod'],s=u['solo'],v=u['spd'],k=six.get(i),c=can(u,lambda f:f[0]=='96' and f[1]=='3'),h=can(u,lambda f:f[0] in('2','16','8') and f[1]=='2'),p=can(u,lambda f:f[1]=='2' and (f[0] in('120','149','92','93') or f[0]=='3' and num(f[3][0])+num(f[3][2])>0))) for i,u in out.items()}
        json.dump(ix,open(SITE+'/lab/units-index.json','w'),ensure_ascii=False,separators=(',',':'));print('written',tot)
