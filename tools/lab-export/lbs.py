from solve import *
from teams import ID,I
import re
SIX=['R&L','Daisy','Rhus','Taivas','Lasswell','Fina']
LBR={r['PR2HIc71']:r for r in nd('tables/mst_decoded/F_LIMITBURST_MST.ndjson')}
want={G.U[ID[n]]['PR2HIc71'] for n in SIX};LV=collections.defaultdict(dict)
for r in nd('tables/mst_decoded/F_LIMITBURST_LV_MST.ndjson'):
    if r['PR2HIc71'] in want: LV[r['PR2HIc71']][int(r['7wV3QZ80'])]=r
def dump(a,d=1):
    r=G.AB.get(a)
    if not r: return
    print('  '*d,a,an(a),'MP',r.get('8cY9hejo'),r['2kq0BpnD'],r['a4hXTIm0'],r['Ha9G5sCS'][:260])
    if d<3:
        for t,p in zip(r['2kq0BpnD'].split('@'),r['Ha9G5sCS'].split('@')):
            if t in('130','157','132','99'):
                for x in dict.fromkeys(re.findall(r'\d{6,10}',p)): dump(x,d+1)
if __name__=='__main__':
    for n in SIX:
        i=G.U[ID[n]]['PR2HIc71'];m=max(LV[i]);print('\n##',n,'cost',LV[i][1]['7LIoPpG9'],LV[i][40]['7LIoPpG9'],LV[i][m]['7LIoPpG9'],'lvmax',m,'fx',LBR[i]['2kq0BpnD'],LBR[i]['a4hXTIm0'],LV[i][m]['Ha9G5sCS'])
    print('\nLASSWELL');[dump(I[k]) for k in 'FIce Crystal IUB Flurry Resolve ClearIce Obl Insect'.split()];dump('1800019810');dump('1800019798')
    print('\nOTHER');[dump(I[k]) for k in 'Vernt EvenIf ButMy CoverP SandOp Domain Facade'.split()]
