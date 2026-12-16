"""Builds the PS2 library meshes from the game's baked models: python3 build.py ../../models.json ../ps2_models.json"""
import sys,json,base64,numpy as np
sys.path.insert(0,__import__('os').path.dirname(__file__));from dec import load;from subdiv import subdivide,normals
J,M=load(sys.argv[1]);out=sys.argv[2]
CAT={'sol':'enemy','zom':'enemy','car':'vehicle','arms':'first_person'}
def cat(k):
    if k.startswith(('sol','zom')):return 'character'
    if k in('rifle','shotgun','pistol','smg'):return 'weapon_fp'
    if k.endswith('_l'):return 'weapon_tp'
    if k=='arms':return 'arms'
    if k.startswith('car'):return 'vehicle'
    return 'prop'
SW={'character':1.0,'arms':1.0,'weapon_fp':.45,'weapon_tp':.45,'vehicle':.6,'prop':.7}
# crease angles: (fold that stays sharp when the source split its normals, fold that always stays sharp)
CA={'character':(38,70),'arms':(38,70),'weapon_fp':(80,100),'weapon_tp':(80,100),'vehicle':(50,75),'prop':(62,80)}
CAP=8000
def offsets(k,m):
    pts=m['meta']['parts'];o=np.array([pt['a'] for pt in pts],float)
    if k=='arms':
        for i in(1,3):o[i]=[0,-pts[i]['fl'],0]
    return o
buf=bytearray();OUT={};stats={}
def put(arr):
    global buf
    while len(buf)%4:buf.append(0)
    o=len(buf);buf+=arr.tobytes();return o
for k,m in M.items():
    c=cat(k);off=offsets(k,m);P=m['p']+off[m['b']];F=m['i'];tris=len(F)
    if tris*4<=CAP:
        AP,APART,NF,NUV,NCR=subdivide(P,m['n'],m['u'],m['b'],F,smooth_w=SW[c],crease_deg=CA[c][0],hard_deg=CA[c][1])
        CN,G=normals(AP,NF,NCR)
        gid={};VP=[];VN=[];VB=[];IDX=[]
        for i in range(len(NF)*3):
            g=G[i]
            if g not in gid:
                v=NF[i//3][i%3];gid[g]=len(VP);VP.append(AP[v]-off[APART[v]]);VN.append(CN[i]);VB.append(APART[v])
            IDX.append(gid[g])
        VP=np.array(VP);VN=np.array(VN);VB=np.array(VB);IDX=np.array(IDX);UV=NUV
    else:
        VP=m['p'];VN=m['n'];VB=m['b'];IDX=m['i'].reshape(-1);UV=m['u']
    assert len(VP)<65536
    s=np.abs(VP).max()/32767
    q=dict(m['meta']);q['parts']=[dict(pt,bind=[round(x,5) for x in off[i]]) for i,pt in enumerate(q['parts'])];q.update(nv=len(VP),nc=len(IDX),s=s)
    q['p']=put(np.round(VP/s).astype(np.int16));q['n']=put(np.clip(np.round(VN*127),-127,127).astype(np.int8))
    q['b']=put(VB.astype(np.uint8));q['i']=put(IDX.astype(np.uint16));q['u']=put(np.clip(np.round(UV*65535),0,65535).astype(np.uint16))
    OUT[k]=q;stats[k]=(c,tris,len(IDX)//3)
    print(f'{k:10s} {c:10s} {tris:6d} -> {len(IDX)//3:6d} tris, {len(VP)} verts',flush=True)
json.dump({'aw':J['aw'],'ah':J['ah'],'m':OUT,'d':base64.b64encode(bytes(buf)).decode()},open(out,'w'),separators=(',',':'))
