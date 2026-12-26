import sys,json,collections
sys.path.insert(0,__import__('os').path.expanduser('~/workspaces/exvius-offline-beta/.agents/skills/ffbe-bis-team-guide/scripts'))
import audit_build as ab
G=ab.GameData()
R=__import__('os').path.expanduser('~/workspaces/exvius-offline-beta/')
C=R+'mods/custom-r17/static/'
def nd(p):
    for l in open(p,encoding='utf-8'):
        if l.strip(): yield json.loads(l)
T='F_TEXT_'
def txt(n):
    import os
    for base in (C,R+'.build/r56_r57_base/static/'):
        p=base+'text_decoded/F_TEXT_%s.ndjson'%n
        if os.path.exists(p): return {r['key'].rsplit('_',1)[1]:r['v'][0] for r in nd(p)}
SIX={'810004627':'Daisy','810004827':'Taivas','810004327':'Lasswell','810005127':'R&L','810004927':'Rhus','810004727':'Fina'}
an=lambda a:G.AN.get('MST_ABILITY_NAME_'+a,a)
ad=lambda a:G.AD.get('MST_ABILITY_SHORTDESCRIPTION_'+a,'').replace('<br>',' / ').replace('\n',' / ')
