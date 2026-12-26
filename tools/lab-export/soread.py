import subprocess,sys,capstone,struct,re
SO=__import__('os').path.expanduser('~/workspaces/exvius-offline-beta/.build/v0213_libgame.so')
D=open(SO,'rb').read()
sy=[l.split(None,2) for l in subprocess.run(['nm','-D',SO],capture_output=True,text=True).stdout.splitlines()]
S={};
for s in sy:
    if len(s)==3 and s[1] in 'TtWw': S[int(s[0],16)]=s[2]
A=sorted(S)
# plt: map relocs
import bisect
shoff=struct.unpack_from('<Q',D,40)[0];n=struct.unpack_from('<H',D,60)[0];si=struct.unpack_from('<H',D,62)[0]
sh=[struct.unpack_from('<IIQQQQIIQQ',D,shoff+i*64) for i in range(n)]
nm=lambda i:D[sh[si][4]+sh[i][0]:].split(b'\0',1)[0].decode() if 0 else D[sh[si][4]+sh[i][0]:D.index(b'\0',sh[si][4]+sh[i][0])].decode()
sec={nm(i):sh[i] for i in range(n)}
ds=sec['.dynsym'];st=sec['.dynstr'];rp=sec['.rela.plt'];got={}
for o in range(rp[4],rp[4]+rp[5],24):
    off,info,add=struct.unpack_from('<QQq',D,o);nn=struct.unpack_from('<I',D,ds[4]+(info>>32)*24)[0];got[off]=D[st[4]+nn:D.index(b'\0',st[4]+nn)].decode()
pl=sec['.plt'];md=capstone.Cs(capstone.CS_ARCH_ARM64,capstone.CS_MODE_ARM);plt={}
code=list(md.disasm(D[pl[4]:pl[4]+pl[5]],pl[3]))
for i,x in enumerate(code):
    if x.mnemonic=='adrp' and i+1<len(code) and code[i+1].mnemonic=='ldr':
        pg=int(x.op_str.split('#')[1],16);m=re.search(r'#(0x[0-9a-f]+|\d+)\]',code[i+1].op_str);plt[x.address]=got.get(pg+(int(m[1],0) if m else 0),'?')
def seg(a):
    for s in sh:
        if s[3]<=a<s[3]+s[5] and s[1]!=8 and s[3]: return s[4]+a-s[3]
def dem(x): return subprocess.run(['c++filt','-_',x],capture_output=True,text=True).stdout.strip()[:110] if x else x
def show(name,mx=400):
    a=next(k for k,v in S.items() if name in v);e=A[bisect.bisect(A,a)];o=seg(a);print('\n==',S[a],hex(a),(e-a)//4)
    for x in list(md.disasm(D[o:o+min(e-a,mx*4)],a)):
        t=''
        if x.mnemonic in('bl','b') and x.op_str.startswith('#'):
            q=int(x.op_str[1:],16);t=S.get(q) or plt.get(q) or ''
        print(f'{x.address:x} {x.mnemonic} {x.op_str}',('; '+t[:120]) if t else '')
if __name__=='__main__':
    for a in sys.argv[1:]:
        q=a.split(':');show(q[0],int(q[1]) if len(q)>1 else 400)
