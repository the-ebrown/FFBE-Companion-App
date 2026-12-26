# Adds to kits.json what the chain needs, from the game's tables: every limit burst's hit frames and weights, who chains alone (165), how fast
# their chains build, and Lasswell's Torrent Footwork.   python3 -I tools/lab-export/chain.py <folder with mst_decoded> <path to site data>
import json,re,sys,os
B,D=sys.argv[1:3];K=json.load(open(D+'/lab/kits.json'))
LB={'Lasswell':'840000318','Fina':'840000324','Daisy':'840000328','Rhus':'840000329','Taivas':'840000339','R&L':'872000106'}
nd=lambda f:(json.loads(l) for l in open(os.path.join(B,f)) if l.strip())
row={r['PR2HIc71']:r for r in nd('F_LIMITBURST_MST.ndjson') if r['PR2HIc71'] in LB.values()}
for u,i in LB.items():
    r=row[i];fr=r['a9DvZ70c'].split('@');ty=r['2kq0BpnD'].split('@');at=next(n for n,t in enumerate(ty) if t in('1','15'));h=[tuple(map(int,x.split(':')[:2])) for x in fr[at].split('-')]
    d=json.load(open(f"{D}/units/{K['units'][u]['uid']}.json"));t=json.dumps(d['skills'],ensure_ascii=False)
    K['units'][u].update(fr=[a for a,_ in h],fw=[b for _,b in h],solo=int('165' in ty),spd=1+int('speed at which elemental chains stack by 100%' in t or 'speed at which non-elemental chains stack by 100%' in t),role=d.get('roles'))
    print(u,len(h),'hits, weights add to',sum(b for _,b in h),'solo',K['units'][u]['solo'],'speed',K['units'][u]['spd'],d.get('roles'))
    print('   ',[e for e in re.findall(r'"([^"]*speed at which[^"]*)"',t)][:4])
# "tag attack" granted to the limit burst by a move: [turns it lasts]
K['units']['Rhus']['moves']['Harmoni']['fx']=[['solo','3','0',['2']]]+[f for f in K['units']['Rhus']['moves']['Harmoni']['fx'] if f[0] not in('165','solo')]
K['units']['Lasswell']['moves']['Torrent']=dict(n='Torrent Footwork',d='Self: Enable tag-team chaining',mp=150,cd=4,first=1,once=0,fx=[['solo','3','0',['4']]])
if '--write' in sys.argv: json.dump(K,open(D+'/lab/kits.json','w'),ensure_ascii=False,separators=(',',':'))
